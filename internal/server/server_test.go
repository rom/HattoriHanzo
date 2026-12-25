package server

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/rom/hattorihanzo/internal/config"
	"github.com/rom/hattorihanzo/internal/game"
	"github.com/rom/hattorihanzo/internal/store"
)

type testEnv struct {
	ts  *httptest.Server
	srv *Server
	now time.Time
}

func newTestServer(t *testing.T) *testEnv {
	t.Helper()
	cfg := config.Default()
	cfg.DataDir = t.TempDir()
	cfg.RateLimit = 10000
	st, err := store.Open(cfg.DataDir, cfg.MaxScores, cfg.MaxProfiles)
	if err != nil {
		t.Fatal(err)
	}
	static := fstest.MapFS{"index.html": {Data: []byte("<!DOCTYPE html><title>t</title>")}, "js/main.js": {Data: []byte("1")}, "models/a.bin": {Data: bytes.Repeat([]byte("pin"), 1000)}}
	s, err := New(cfg, static, st, slog.New(slog.NewTextHandler(io.Discard, nil)))
	if err != nil {
		t.Fatal(err)
	}
	e := &testEnv{srv: s, now: time.Now()}
	s.now = func() time.Time { return e.now }
	s.games.now = s.now
	e.ts = httptest.NewServer(s.Handler())
	t.Cleanup(e.ts.Close)
	return e
}

func (e *testEnv) do(t *testing.T, method, path string, body any, head map[string]string) (*http.Response, map[string]any) {
	t.Helper()
	b, _ := json.Marshal(body)
	req, _ := http.NewRequest(method, e.ts.URL+path, bytes.NewReader(b))
	if method == "POST" {
		req.Header.Set("Content-Type", "application/json")
	}
	for k, v := range head {
		req.Header.Set(k, v)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	var out map[string]any
	if strings.HasPrefix(res.Header.Get("Content-Type"), "application/json") {
		_ = json.NewDecoder(res.Body).Decode(&out)
	}
	return res, out
}

func (e *testEnv) post(t *testing.T, path string, body any) (int, map[string]any) {
	t.Helper()
	res, out := e.do(t, "POST", path, body, nil)
	return res.StatusCode, out
}

func (e *testEnv) get(t *testing.T, path string) (int, map[string]any) {
	t.Helper()
	res, out := e.do(t, "GET", path, nil, nil)
	return res.StatusCode, out
}

func TestHealthAndHeaders(t *testing.T) {
	e := newTestServer(t)
	if code, _ := e.get(t, "/healthz"); code != 200 {
		t.Fatal(code)
	}
	res, _ := e.do(t, "GET", "/", nil, nil)
	csp := res.Header.Get("Content-Security-Policy")
	for _, want := range []string{"script-src 'self';", "frame-ancestors 'self'", "object-src 'none'"} {
		if !strings.Contains(csp, want) {
			t.Errorf("csp %q lacks %q", csp, want)
		}
	}
	if strings.Contains(csp, "unsafe-inline") || res.Header.Get("X-Content-Type-Options") != "nosniff" {
		t.Error("headers too weak")
	}
	for path, want := range map[string]string{"/": "text/html", "/js/main.js": "text/javascript", "/models/a.bin": "application/octet-stream"} {
		if res, _ := e.do(t, "GET", path, nil, nil); !strings.HasPrefix(res.Header.Get("Content-Type"), want) {
			t.Errorf("%s: %q", path, res.Header.Get("Content-Type"))
		}
	}
	if code, _ := e.get(t, "/../../etc/passwd"); code != 404 {
		t.Errorf("traversal: %d", code)
	}
	if res, _ := e.do(t, "DELETE", "/", nil, nil); res.StatusCode != 405 {
		t.Errorf("DELETE: %d", res.StatusCode)
	}
}

func TestCompression(t *testing.T) {
	e := newTestServer(t)
	for range 2 {
		req, _ := http.NewRequest("GET", e.ts.URL+"/models/a.bin", nil)
		req.Header.Set("Accept-Encoding", "gzip")
		res, err := http.DefaultTransport.RoundTrip(req)
		if err != nil || res.Header.Get("Content-Encoding") != "gzip" {
			t.Fatal(err, res.Header)
		}
		zr, err := gzip.NewReader(res.Body)
		if err != nil {
			t.Fatal(err)
		}
		if b, _ := io.ReadAll(zr); len(b) != 3000 {
			t.Errorf("%d bytes", len(b))
		}
		res.Body.Close()
	}
	res, _ := e.do(t, "GET", "/models/a.bin", nil, nil)
	if res2, _ := e.do(t, "GET", "/models/a.bin", nil, map[string]string{"If-None-Match": res.Header.Get("ETag")}); res2.StatusCode != 304 {
		t.Errorf("etag: %d", res2.StatusCode)
	}
}

// The list in the configuration mirrors the catalogue.
func TestConfigLists(t *testing.T) {
	var d []string
	for _, x := range game.Data.Difficulties {
		d = append(d, x.ID)
	}
	if !slices.Equal(d, config.Difficulties) {
		t.Errorf("config: %v", config.Difficulties)
	}
}

func start(name string, level int) map[string]any {
	return map[string]any{"name": name, "level": level, "difficulty": "hard"}
}

func victory(kills int) map[string]any {
	return map[string]any{"won": true, "time": 40.5, "health": 80, "combo": 6, "parries": 2, "kills": kills, "taken": 1, "vip": 0}
}

func TestChapterToTopList(t *testing.T) {
	e := newTestServer(t)
	code, g := e.post(t, "/api/games", start("Ada", 1))
	if code != 200 {
		t.Fatal(code, g)
	}
	id := g["id"].(string)
	if code, _ := e.post(t, "/api/scores", map[string]any{"game": id, "name": "Ada"}); code != 409 {
		t.Errorf("submitted before the end: %d", code)
	}
	if code, _ := e.post(t, "/api/games/"+id+"/finish", victory(1)); code != 422 {
		t.Errorf("instant victory: %d", code)
	}
	e.now = e.now.Add(time.Minute)
	code, r := e.post(t, "/api/games/"+id+"/finish", victory(1))
	if code != 200 {
		t.Fatal(code, r)
	}
	p, before := r["player"].(map[string]any), r["before"].(map[string]any)
	if r["first"] != true || r["record"] != true || r["place"].(float64) != 1 || r["xp"].(float64) != 120 {
		t.Errorf("result %v", r)
	}
	for _, k := range []string{"xp", "stamina", "strength", "health"} {
		if p[k].(float64) <= before[k].(float64) {
			t.Errorf("%s did not grow", k)
		}
	}
	if code, _ := e.post(t, "/api/games/"+id+"/finish", victory(1)); code != 409 {
		t.Errorf("finished twice: %d", code)
	}
	code, sub := e.post(t, "/api/scores", map[string]any{"game": id, "name": "Mallory", "score": 99999999, "difficulty": "hard"})
	if code != 200 || sub["place"].(float64) != 1 || sub["score"].(float64) != r["points"].(float64) {
		t.Error(code, sub)
	}
	_, top := e.get(t, "/api/scores?difficulty=all")
	if l := top["entries"].([]any); len(l) != 1 || l[0].(map[string]any)["difficulty"] != "hard" || l[0].(map[string]any)["name"] != "Ada" {
		t.Errorf("top %v", l)
	}
	if code, _ := e.get(t, "/api/scores?difficulty=nope"); code != 400 {
		t.Errorf("bad difficulty: %d", code)
	}
	if _, p := e.get(t, "/api/profile?name=ada"); p["won"].(float64) != 1 || p["next"].(float64) != 2 {
		t.Errorf("profile %v", p)
	}
}

func TestUnlocking(t *testing.T) {
	e := newTestServer(t)
	if code, _ := e.post(t, "/api/games", start("Bo", 2)); code != 403 {
		t.Errorf("closed chapter: %d", code)
	}
	for n := 1; n <= 2; n++ {
		code, g := e.post(t, "/api/games", start("Bo", n))
		if code != 200 {
			t.Fatal(n, code, g)
		}
		e.now = e.now.Add(time.Minute)
		if code, r := e.post(t, "/api/games/"+g["id"].(string)+"/finish", victory(1)); code != 200 {
			t.Fatal(code, r)
		}
	}
	_, top := e.get(t, "/api/scores?difficulty=hard")
	if l := top["entries"].([]any); len(l) != 1 || l[0].(map[string]any)["chapters"].(float64) != 2 {
		t.Errorf("one row with the sum: %v", l)
	}
	// a defeat neither counts nor opens anything
	_, g := e.post(t, "/api/games", start("Bo", 3))
	code, r := e.post(t, "/api/games/"+g["id"].(string)+"/finish", map[string]any{"won": false, "time": 3})
	if code != 200 || r["points"].(float64) != 0 || r["xp"].(float64) != 0 {
		t.Error(code, r)
	}
	if code, _ := e.post(t, "/api/games", start("Bo", 4)); code != 403 {
		t.Errorf("opened by a defeat: %d", code)
	}
	e.srv.cfg.UnlockAll = true
	if code, _ := e.post(t, "/api/games", start("Bo", 40)); code != 200 {
		t.Errorf("unlockAll: %d", code)
	}
}

func TestRefusals(t *testing.T) {
	e := newTestServer(t)
	for name, head := range map[string]map[string]string{
		"cross site": {"Sec-Fetch-Site": "cross-site"}, "origin": {"Origin": "https://evil.example"}, "form": {"Content-Type": "text/plain"},
	} {
		if res, _ := e.do(t, "POST", "/api/games", start("Eve", 1), head); res.StatusCode < 400 {
			t.Errorf("%s: %d", name, res.StatusCode)
		}
	}
	bad := start("Eve", 1)
	bad["extra"] = 1
	if code, _ := e.post(t, "/api/games", bad); code != 400 {
		t.Errorf("unknown field: %d", code)
	}
	if code, _ := e.post(t, "/api/games", start("<script>", 1)); code != 400 {
		t.Errorf("name: %d", code)
	}
	if code, _ := e.post(t, "/api/games/"+strings.Repeat("0", 32)+"/finish", victory(1)); code != 404 {
		t.Errorf("no such game: %d", code)
	}
	if code, _ := e.post(t, "/api/games", map[string]any{"name": strings.Repeat("x", 20<<10)}); code != 400 {
		t.Errorf("huge body: %d", code)
	}
}

func TestGameLimits(t *testing.T) {
	e := newTestServer(t)
	e.srv.games.maxIP = 3
	first := ""
	for i := range 4 {
		_, g := e.post(t, "/api/games", start("Ada", 1))
		if i == 0 {
			first = g["id"].(string)
		}
		e.now = e.now.Add(time.Second)
	}
	if e.srv.games.count() != 3 || e.srv.games.get(first) != nil {
		t.Error("the oldest game should have been dropped")
	}
	e.now = e.now.Add(24 * time.Hour)
	e.srv.games.sweep()
	if e.srv.games.count() != 0 {
		t.Error("idle games survive")
	}
}

func TestRateLimit(t *testing.T) {
	e := newTestServer(t)
	e.srv.limiter = newLimiter(1, 3)
	last := 0
	for range 6 {
		last, _ = e.get(t, "/api/info")
	}
	if last != 429 {
		t.Errorf("no limit: %d", last)
	}
}
