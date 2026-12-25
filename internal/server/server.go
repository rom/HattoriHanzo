// Package server serves the HattoriHanzo web client and its JSON API.
package server

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"mime"
	"net"
	"net/http"
	"net/netip"
	"path"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/rom/hattorihanzo/internal/config"
	"github.com/rom/hattorihanzo/internal/game"
	"github.com/rom/hattorihanzo/internal/store"
)

// Version is set at build time.
var Version = "dev"

// Server is the HTTP application.
type Server struct {
	cfg     config.Config
	log     *slog.Logger
	static  fs.FS
	store   *store.Store
	games   *games
	limiter *limiter
	proxies []netip.Prefix
	csp     string
	mux     *http.ServeMux
	gz      sync.Map // compressed files by ETag
	now     func() time.Time
}

// New builds the server.
func New(cfg config.Config, static fs.FS, st *store.Store, log *slog.Logger) (*Server, error) {
	proxies, err := cfg.ProxyPrefixes()
	if err != nil {
		return nil, err
	}
	s := &Server{cfg: cfg, log: log, static: static, store: st, proxies: proxies,
		games:   newGames(cfg.MaxGames, cfg.MaxGamesIP, cfg.GameTTL.Duration),
		limiter: newLimiter(cfg.RateLimit, cfg.RateLimit*4), now: time.Now}
	fa := strings.TrimSpace(cfg.FrameAncestors)
	if fa == "" {
		fa = "'none'"
	}
	s.csp = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; " +
		"font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; " +
		"form-action 'self'; frame-ancestors " + fa
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		io.WriteString(w, "ok\n")
	})
	mux.HandleFunc("GET /api/info", s.api(s.handleInfo))
	mux.HandleFunc("GET /api/scores", s.api(s.handleScores))
	mux.HandleFunc("POST /api/scores", s.api(s.handleSubmit))
	mux.HandleFunc("GET /api/profile", s.api(s.handleProfile))
	mux.HandleFunc("POST /api/games", s.api(s.handleCreate))
	mux.HandleFunc("POST /api/games/{id}/finish", s.api(s.handleFinish))
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		writeErr(w, http.StatusNotFound, "no such API")
	})
	mux.HandleFunc("/", s.handleStatic)
	s.mux = mux
	return s, nil
}

// Handler returns the root handler with the security middleware.
func (s *Server) Handler() http.Handler {
	return s.securityHeaders(s.mux)
}

// Janitor drops idle games until stop is closed.
func (s *Server) Janitor(stop <-chan struct{}) {
	t := time.NewTicker(time.Minute)
	defer t.Stop()
	for {
		select {
		case <-stop:
			return
		case <-t.C:
			s.games.sweep()
			s.limiter.sweep()
		}
	}
}

// Shutdown is called once the listeners are closed. Everything is written
// when a game ends, so there is nothing to flush.
func (s *Server) Shutdown() {
	s.log.Info("games dropped at shutdown", "count", s.games.count())
}

func (s *Server) securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", s.csp)
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Cross-Origin-Resource-Policy", "same-origin")
		h.Set("Cross-Origin-Opener-Policy", "same-origin")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), fullscreen=(self), gamepad=(self), autoplay=(self)")
		if s.cfg.TLS() {
			h.Set("Strict-Transport-Security", "max-age=31536000")
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Method != http.MethodPost {
			writeErr(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// clientIP returns the address of the client, honouring X-Forwarded-For
// only from trusted proxies.
func (s *Server) clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	addr, err := netip.ParseAddr(host)
	if err != nil {
		return host
	}
	addr = addr.Unmap()
	trusted := func(a netip.Addr) bool {
		for _, p := range s.proxies {
			if p.Contains(a) {
				return true
			}
		}
		return false
	}
	if !trusted(addr) {
		return addr.String()
	}
	// walk X-Forwarded-For from the right, skipping trusted proxies
	parts := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
	for i := len(parts) - 1; i >= 0; i-- {
		a, err := netip.ParseAddr(strings.TrimSpace(parts[i]))
		if err != nil {
			break
		}
		a = a.Unmap()
		if !trusted(a) {
			return a.String()
		}
		addr = a
	}
	return addr.String()
}

type apiFunc func(w http.ResponseWriter, r *http.Request) (any, error)

type httpError struct {
	code int
	msg  string
}

func (e *httpError) Error() string { return e.msg }

func badRequest(format string, a ...any) error {
	return &httpError{http.StatusBadRequest, fmt.Sprintf(format, a...)}
}

// api wraps a JSON handler with rate limiting, CSRF checks and errors.
func (s *Server) api(fn apiFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		ip := s.clientIP(r)
		if !s.limiter.allow(ip) {
			w.Header().Set("Retry-After", "1")
			writeErr(w, http.StatusTooManyRequests, "slow down")
			return
		}
		if r.Method == http.MethodPost {
			ct, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
			if ct != "application/json" {
				writeErr(w, http.StatusUnsupportedMediaType, "JSON expected")
				return
			}
			if !sameOrigin(r) {
				writeErr(w, http.StatusForbidden, "cross-origin request refused")
				return
			}
			r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
		}
		v, err := fn(w, r)
		if err != nil {
			var he *httpError
			switch {
			case errors.As(err, &he):
				writeErr(w, he.code, he.msg)
			case errors.Is(err, errTooMany):
				writeErr(w, http.StatusServiceUnavailable, err.Error())
			default:
				s.log.Error("api", "path", r.URL.Path, "err", err)
				writeErr(w, http.StatusInternalServerError, "internal error")
			}
			return
		}
		writeJSON(w, http.StatusOK, v)
	}
}

// sameOrigin rejects browser requests sent from other sites.
func sameOrigin(r *http.Request) bool {
	if site := r.Header.Get("Sec-Fetch-Site"); site != "" && site != "same-origin" && site != "none" {
		return false
	}
	o := r.Header.Get("Origin")
	if o == "" || o == "null" {
		return o == ""
	}
	i := strings.Index(o, "://")
	return i >= 0 && strings.EqualFold(o[i+3:], r.Host)
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	enc := json.NewEncoder(w)
	_ = enc.Encode(v)
}

func writeErr(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, code, map[string]string{"error": msg})
}

func decode(r *http.Request, v any) error {
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		return badRequest("bad request: %v", err)
	}
	return nil
}

// ---------------------------------------------------------------------------
// static files

func (s *Server) handleStatic(w http.ResponseWriter, r *http.Request) {
	p := path.Clean("/" + r.URL.Path)
	if p == "/" {
		p = "/index.html"
	}
	name := strings.TrimPrefix(p, "/")
	st, err := fs.Stat(s.static, name)
	if err != nil || st.IsDir() {
		http.NotFound(w, r)
		return
	}
	b, err := fs.ReadFile(s.static, name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	ext := path.Ext(name)
	ct := mime.TypeByExtension(ext)
	switch ext {
	case ".js":
		ct = "text/javascript; charset=utf-8"
	case ".webmanifest":
		ct = "application/manifest+json"
	case ".woff2":
		ct = "font/woff2"
	case ".svg":
		ct = "image/svg+xml"
	case ".html":
		ct = "text/html; charset=utf-8"
	case ".css":
		ct = "text/css; charset=utf-8"
	case ".webp":
		ct = "image/webp"
	case ".bin":
		ct = "application/octet-stream"
	}
	if ct == "" {
		ct = "application/octet-stream"
	}
	w.Header().Set("Content-Type", ct)
	if strings.HasPrefix(name, "fonts/") || strings.HasPrefix(name, "vendor/") || strings.HasPrefix(name, "tex/") || strings.HasPrefix(name, "sky/") {
		w.Header().Set("Cache-Control", "public, max-age=604800")
	} else {
		w.Header().Set("Cache-Control", "no-cache")
	}
	etag := fmt.Sprintf("\"%x-%x\"", len(b), fnv(b))
	w.Header().Set("ETag", etag)
	if r.Header.Get("If-None-Match") == etag {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	w.Header().Add("Vary", "Accept-Encoding")
	if packable(ext) && len(b) > 1400 && strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
		b = s.packed(etag, b)
		w.Header().Set("Content-Encoding", "gzip")
	}
	w.Header().Set("Content-Length", strconv.Itoa(len(b)))
	if r.Method == http.MethodHead {
		return
	}
	_, _ = w.Write(b)
}

// packable tells which files shrink: scripts to a third, models a little. Images and fonts are compressed already.
func packable(ext string) bool {
	switch ext {
	case ".js", ".css", ".html", ".svg", ".webmanifest", ".bin":
		return true
	}
	return false
}

// packed returns the compressed file, compressing it the first time only.
func (s *Server) packed(etag string, b []byte) []byte {
	if v, ok := s.gz.Load(etag); ok {
		return v.([]byte)
	}
	var buf bytes.Buffer
	zw, _ := gzip.NewWriterLevel(&buf, gzip.BestCompression)
	_, _ = zw.Write(b)
	_ = zw.Close()
	s.gz.Store(etag, buf.Bytes())
	return buf.Bytes()
}

func fnv(b []byte) uint64 {
	h := uint64(14695981039346656037)
	for _, c := range b {
		h ^= uint64(c)
		h *= 1099511628211
	}
	return h
}

// ---------------------------------------------------------------------------
// API

func (s *Server) handleInfo(w http.ResponseWriter, r *http.Request) (any, error) {
	c := s.cfg
	return map[string]any{
		"title": c.Title, "version": Version, "exitUrl": c.ExitURL, "topN": c.TopN, "unlockAll": c.UnlockAll,
		"defaults": map[string]any{
			"difficulty": c.DefaultDifficulty, "theme": c.DefaultTheme, "lang": c.DefaultLang, "quality": c.DefaultQuality,
			"camera": c.DefaultCamera, "blood": c.DefaultBlood, "demoSeconds": c.DemoSeconds,
		},
	}, nil
}

func (s *Server) handleScores(w http.ResponseWriter, r *http.Request) (any, error) {
	d := r.URL.Query().Get("difficulty")
	if d == "" {
		d = "all"
	}
	if _, ok := game.FindDifficulty(d); !ok && d != "all" {
		return nil, badRequest("unknown difficulty")
	}
	n := s.cfg.TopN
	if v, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && v > 0 && v <= s.cfg.MaxScores {
		n = v
	}
	return map[string]any{"difficulty": d, "entries": s.store.Top(d, n)}, nil
}

// playerInfo is everything the client shows about a player.
func playerInfo(p store.Profile) map[string]any {
	rank, into, need := game.Rank(p.XP)
	won := p.Chapters()
	hp, st, str := game.Hero(won)
	levels := p.Levels
	if levels == nil {
		levels = map[string]map[int]store.Best{}
	}
	next := 1
	for next < len(game.Data.Levels) && p.Won(next) {
		next++
	}
	return map[string]any{"name": p.Name, "xp": p.XP, "rank": rank, "title": game.Title(rank), "into": into, "need": need,
		"won": won, "next": next, "health": hp, "stamina": st, "strength": str,
		"fights": p.Fights, "wins": p.Wins, "kills": p.Kills, "parries": p.Parries, "levels": levels}
}

func (s *Server) handleProfile(w http.ResponseWriter, r *http.Request) (any, error) {
	name, err := store.CleanName(r.URL.Query().Get("name"))
	if err != nil {
		return nil, badRequest("%s", err.Error())
	}
	return playerInfo(s.store.Profile(name)), nil
}

// handleCreate starts a chapter.
func (s *Server) handleCreate(w http.ResponseWriter, r *http.Request) (any, error) {
	var su game.Setup
	if err := decode(r, &su); err != nil {
		return nil, err
	}
	name, err := store.CleanName(su.Name)
	if err != nil {
		return nil, badRequest("%s", err.Error())
	}
	su.Name = name
	if err := su.Validate(); err != nil {
		return nil, badRequest("%s", err.Error())
	}
	p := s.store.Profile(name)
	if su.Level > 1 && !s.cfg.UnlockAll && !p.Won(su.Level-1) && !p.Won(su.Level) {
		return nil, &httpError{http.StatusForbidden, "this chapter is still closed"}
	}
	id, err := s.games.create(su, s.clientIP(r))
	if err != nil {
		return nil, err
	}
	s.log.Info("chapter started", "level", su.Level, "difficulty", su.Difficulty)
	return map[string]any{"id": id, "player": playerInfo(p)}, nil
}

func (s *Server) lookup(r *http.Request, id string) (*liveGame, error) {
	if len(id) != 32 {
		return nil, &httpError{http.StatusNotFound, "no such game"}
	}
	g := s.games.get(id)
	if g == nil {
		return nil, &httpError{http.StatusNotFound, "this game has ended or expired"}
	}
	if g.owner != s.clientIP(r) {
		return nil, &httpError{http.StatusNotFound, "no such game"}
	}
	return g, nil
}

// handleFinish scores a finished chapter, lets the player grow and keeps
// the top list up to date.
func (s *Server) handleFinish(w http.ResponseWriter, r *http.Request) (any, error) {
	var rep game.Report
	if err := decode(r, &rep); err != nil {
		return nil, err
	}
	g, err := s.lookup(r, r.PathValue("id"))
	if err != nil {
		return nil, err
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.done {
		return nil, &httpError{http.StatusConflict, "this game is already over"}
	}
	su := g.setup
	if err := su.Check(rep, s.now().Sub(g.started), time.Duration(s.cfg.MinLevelSeconds*float64(time.Second))); err != nil {
		s.log.Warn("report rejected", "ip", s.clientIP(r), "level", su.Level, "err", err)
		return nil, &httpError{http.StatusUnprocessableEntity, err.Error()}
	}
	g.done, g.points = true, su.Points(rep)
	before := s.store.Profile(su.Name)
	first := rep.Won && !before.Won(su.Level)
	var xp int64
	record := false
	p, err := s.store.Update(su.Name, func(p *store.Profile) {
		p.Fights++
		p.Kills += rep.Kills
		if !rep.Won {
			return
		}
		p.Parries += rep.Parries
		p.Wins++
		xp = game.Data.Levels[su.Level-1].XP
		if !first {
			xp /= 5
		}
		p.XP += xp
		if p.Levels[su.Difficulty] == nil {
			p.Levels[su.Difficulty] = map[int]store.Best{}
		}
		b, had := p.Levels[su.Difficulty][su.Level]
		if record = !had || g.points > b.Points; record {
			p.Levels[su.Difficulty][su.Level] = store.Best{Points: g.points, Time: rep.Time, Health: rep.Health}
		}
	})
	if err != nil {
		return nil, err
	}
	rank := 0
	rk, _, _ := game.Rank(p.XP)
	was, _, _ := game.Rank(before.XP)
	if record {
		n, pts := p.Total(su.Difficulty)
		if rank, err = s.store.Add(store.Entry{Name: su.Name, Score: pts, Date: s.now().UTC(), Difficulty: su.Difficulty, Chapters: n, Rank: rk}); err != nil {
			return nil, err
		}
	}
	s.log.Info("chapter finished", "level", su.Level, "difficulty", su.Difficulty, "won", rep.Won, "points", g.points)
	return map[string]any{"points": g.points, "xp": xp, "first": first, "record": record, "rankUp": rk > was, "place": rank, "before": playerInfo(before), "player": playerInfo(p)}, nil
}

// handleSubmit tells where the player stands when the session ends. The
// arcade launcher watches POSTs to this path to learn that a round is over;
// the top list itself is kept by handleFinish, and the client's "score" is
// only informational.
func (s *Server) handleSubmit(w http.ResponseWriter, r *http.Request) (any, error) {
	var req struct {
		Game       string `json:"game"`
		Name       string `json:"name"`
		Score      int64  `json:"score"`
		Difficulty string `json:"difficulty"`
	}
	if err := decode(r, &req); err != nil {
		return nil, err
	}
	g, err := s.lookup(r, req.Game)
	if err != nil {
		return nil, err
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	if !g.done {
		return nil, &httpError{http.StatusConflict, "the game is not over"}
	}
	p := s.store.Profile(g.setup.Name)
	n, pts := p.Total(g.setup.Difficulty)
	place := 0
	for i, x := range s.store.Top("all", s.cfg.TopN) {
		if store.Key(x.Name) == store.Key(p.Name) && x.Difficulty == g.setup.Difficulty {
			place = i + 1
		}
	}
	return map[string]any{"score": pts, "chapters": n, "place": place, "difficulty": g.setup.Difficulty}, nil
}
