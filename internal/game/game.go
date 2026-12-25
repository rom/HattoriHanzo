// Package game knows the chapters, the difficulties and the scoring. The
// tables come from the client (tools/catalog.mjs), so both sides count alike.
package game

import (
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"time"
)

// Level is one chapter.
type Level struct {
	N      int    `json:"n"`
	Title  string `json:"title"`
	Mode   string `json:"mode"`
	Boss   bool   `json:"boss"`
	VIP    bool   `json:"vip"`
	Points int    `json:"points"` // to win a training match
	Foes   int    `json:"foes"`
	XP     int64  `json:"xp"`
}

// Difficulty scales the points; the client scales the opponents.
type Difficulty struct {
	ID    string  `json:"id"`
	Name  string  `json:"name"`
	Score float64 `json:"score"`
}

//go:embed catalog.json
var raw []byte

// Data is the catalogue.
var Data struct {
	Levels       []Level      `json:"levels"`
	Difficulties []Difficulty `json:"difficulties"`
	Ranks        []string     `json:"ranks"`
}

func init() {
	if err := json.Unmarshal(raw, &Data); err != nil {
		panic(err)
	}
}

// FindDifficulty looks up a difficulty by id.
func FindDifficulty(id string) (Difficulty, bool) {
	for _, d := range Data.Difficulties {
		if d.ID == id {
			return d, true
		}
	}
	return Difficulty{}, false
}

// Setup is a request to start a chapter.
type Setup struct {
	Name       string `json:"name"`
	Level      int    `json:"level"`
	Difficulty string `json:"difficulty"`
}

// Validate checks level and difficulty.
func (s Setup) Validate() error {
	if s.Level < 1 || s.Level > len(Data.Levels) {
		return errors.New("no such chapter")
	}
	if _, ok := FindDifficulty(s.Difficulty); !ok {
		return errors.New("unknown difficulty")
	}
	return nil
}

// Report is what the client tells about a finished chapter.
type Report struct {
	Won     bool    `json:"won"`
	Time    float64 `json:"time"`    // seconds of game time
	Health  int     `json:"health"`  // per cent left
	Combo   int     `json:"combo"`   // best row of hits
	Parries int     `json:"parries"` // perfect ones
	Kills   int     `json:"kills"`
	Taken   int     `json:"taken"` // hits received
	VIP     int     `json:"vip"`   // per cent health of the protected
}

// Check refuses reports that cannot be true. elapsed is the server's clock.
func (s Setup) Check(r Report, elapsed, least time.Duration) error {
	l := Data.Levels[s.Level-1]
	if math.IsNaN(r.Time) || r.Time < 0 || r.Time > 24*3600 || r.Health < 0 || r.Health > 100 || r.VIP < 0 || r.VIP > 100 || r.Combo < 0 || r.Parries < 0 || r.Kills < 0 || r.Taken < 0 {
		return errors.New("the report does not fit the chapter")
	}
	if !r.Won {
		return nil
	}
	if r.Time < least.Seconds() || elapsed.Seconds()*1.05+1 < r.Time {
		return errors.New("that was too fast to be true")
	}
	if r.Health < 1 && l.Mode != "points" && l.Mode != "mind" || l.VIP != (r.VIP > 0) {
		return errors.New("the report does not fit the chapter")
	}
	if float64(r.Combo) > 5+r.Time*6 || float64(r.Parries) > 3+r.Time*4 || r.Kills > l.Foes {
		return errors.New("the report does not fit the chapter")
	}
	return nil
}

// Points is the same sum as score() in web/js/core/fight.js.
func (s Setup) Points(r Report) int64 {
	if !r.Won {
		return 0
	}
	l := Data.Levels[s.Level-1]
	d, _ := FindDifficulty(s.Difficulty)
	par := 75.0
	switch {
	case l.Mode == "battle":
		par = 150
	case l.Mode == "mind":
		par = 90
	case l.Boss:
		par = 170
	case l.Mode == "escort":
		par = 120
	}
	base := 500 + l.N*60
	if l.Boss {
		base += 1500
	}
	if l.N == len(Data.Levels) {
		base += 5000
	}
	diff := float64(par - r.Time) // the conversion keeps arm64 from fusing the operations
	quick := math.Max(0, math.Round(float64(diff*8)))
	sum := float64(base+r.Health*8+min(r.Combo, 40)*15+min(r.Parries, 40)*25+r.VIP*5) + quick
	return int64(math.Round(sum * d.Score))
}

// Rank turns experience into a rank: its number, the points into it and the
// points it takes.
func Rank(xp int64) (level int, into, need int64) {
	level, need = 1, 150
	for xp >= need {
		xp -= need
		level++
		need = int64(math.Round(float64(float64(need)*1.12) + 20))
	}
	return level, xp, need
}

// Title is the name of a rank.
func Title(level int) string { return Data.Ranks[min(len(Data.Ranks)-1, (level-1)/2)] }

// Hero is what a player has grown to after winning a number of chapters.
func Hero(won int) (health, stamina int, strength float64) {
	return 120 + won*5, 100 + won*3, 1 + float64(won)*0.045
}

func (l Level) String() string { return fmt.Sprintf("%d %s", l.N, l.Title) }
