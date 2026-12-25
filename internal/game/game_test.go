package game

import (
	"encoding/json"
	"os"
	"testing"
	"time"
)

func TestCatalogue(t *testing.T) {
	if len(Data.Levels) != 40 || len(Data.Difficulties) != 6 {
		t.Fatalf("%d levels, %d difficulties", len(Data.Levels), len(Data.Difficulties))
	}
	for i, l := range Data.Levels {
		if l.N != i+1 || l.Title == "" || l.XP < 100 || l.Boss != (l.N%10 == 0) {
			t.Errorf("%+v", l)
		}
	}
}

// The browser and the server must count alike.
func TestParity(t *testing.T) {
	b, err := os.ReadFile("testdata/parity.json")
	if err != nil {
		t.Fatal(err)
	}
	var v struct {
		Sums []struct {
			Level      int
			Difficulty string
			Report     Report
			Points     int64
		}
		Heroes []struct {
			XP, Into, Need int64
			Rank           int
			Title          string
		}
	}
	if err := json.Unmarshal(b, &v); err != nil {
		t.Fatal(err)
	}
	for _, c := range v.Sums {
		if got := (Setup{Level: c.Level, Difficulty: c.Difficulty}).Points(c.Report); got != c.Points {
			t.Errorf("%+v: got %d", c, got)
		}
	}
	for _, h := range v.Heroes {
		if l, into, need := Rank(h.XP); l != h.Rank || into != h.Into || need != h.Need || Title(l) != h.Title {
			t.Errorf("xp %d: %d %d %d %s, want %+v", h.XP, l, into, need, Title(l), h)
		}
	}
}

func TestCheck(t *testing.T) {
	ok := Report{Won: true, Time: 30, Health: 50, Combo: 5, Parries: 2, Kills: 1}
	s := Setup{Level: 4, Difficulty: "normal"}
	if err := s.Check(ok, 31*time.Second, 4*time.Second); err != nil {
		t.Error(err)
	}
	for name, f := range map[string]func(r *Report){
		"too fast": func(r *Report) { r.Time = 2 }, "clock": func(r *Report) { r.Time = 60 }, "dead": func(r *Report) { r.Health = 0 }, "health": func(r *Report) { r.Health = 101 },
		"combo": func(r *Report) { r.Combo = 900 }, "parries": func(r *Report) { r.Parries = 900 }, "vip": func(r *Report) { r.VIP = 50 }, "kills": func(r *Report) { r.Kills = 9 }, "negative": func(r *Report) { r.Taken = -1 },
	} {
		r := ok
		f(&r)
		if s.Check(r, 31*time.Second, 4*time.Second) == nil {
			t.Errorf("%s accepted", name)
		}
	}
	if (Setup{Level: 41, Difficulty: "normal"}).Validate() == nil || (Setup{Level: 1, Difficulty: "godlike"}).Validate() == nil {
		t.Error("bad setup accepted")
	}
	if err := s.Check(Report{Time: 1}, time.Second, 4*time.Second); err != nil {
		t.Errorf("a quick defeat is always possible: %v", err)
	}
}
