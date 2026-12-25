package store

import (
	"testing"
	"time"
)

func TestCleanName(t *testing.T) {
	for _, ok := range []string{"Ada", "Big Tony", "o'neil", "x_y-z.1"} {
		if _, err := CleanName(ok); err != nil {
			t.Errorf("%q rejected: %v", ok, err)
		}
	}
	for _, bad := range []string{"", "<script>", "a\u202eb", "seventeen chars!!"} {
		if _, err := CleanName(bad); err == nil {
			t.Errorf("%q accepted", bad)
		}
	}
}

func TestScoresPersistAndRank(t *testing.T) {
	dir := t.TempDir()
	s, err := Open(dir, 3, 10)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	for i, sc := range []int64{50, 300, 120, 10} {
		if _, err := s.Add(Entry{Name: string(rune('A' + i)), Score: sc, Difficulty: "normal", Date: now.Add(time.Duration(i))}); err != nil {
			t.Fatal(err)
		}
	}
	rank, err := s.Add(Entry{Name: "Q", Score: 200, Difficulty: "normal", Date: now})
	if err != nil || rank != 2 {
		t.Fatalf("rank %d err %v", rank, err)
	}
	if r, _ := s.Add(Entry{Name: "q", Score: 210, Difficulty: "normal", Date: now}); r != 2 || len(s.Top("normal", 10)) != 3 {
		t.Error("a player should have one row per difficulty")
	}
	s.Add(Entry{Name: "H", Score: 999, Difficulty: "hard", Date: now})

	s2, err := Open(dir, 3, 10)
	if err != nil {
		t.Fatal(err)
	}
	top := s2.Top("normal", 10)
	if len(top) != 3 || top[0].Score != 300 || top[1].Score != 210 || top[2].Score != 120 {
		t.Fatalf("normal list after reload: %+v", top)
	}
	all := s2.Top("all", 2)
	if len(all) != 2 || all[0].Score != 999 {
		t.Fatalf("overall list: %+v", all)
	}
}

func TestProfiles(t *testing.T) {
	s, _ := Open(t.TempDir(), 10, 10)
	if _, err := s.Update("Ada", func(p *Profile) { p.XP += 120 }); err != nil {
		t.Fatal(err)
	}
	p := s.Profile("ada")
	if p.XP != 120 {
		t.Fatalf("profile lookup is not case-insensitive: %+v", p)
	}
}

func TestProfileCopyIsolated(t *testing.T) {
	s, _ := Open(t.TempDir(), 10, 10)
	p, _ := s.Update("Ada", func(p *Profile) { p.Levels["easy"] = map[int]Best{1: {Points: 2}} })
	p.Levels["easy"][1] = Best{Points: 7}
	if got := s.Profile("Ada").Levels["easy"][1].Points; got != 2 {
		t.Fatalf("profile map shared with caller: %d", got)
	}
}

func TestProfileSums(t *testing.T) {
	p := Profile{Levels: map[string]map[int]Best{"easy": {1: {Points: 10}, 2: {Points: 5}}, "hard": {2: {Points: 7}}}}
	n, pts := p.Total("easy")
	if n != 2 || pts != 15 || p.Chapters() != 2 || !p.Won(2) || p.Won(3) {
		t.Errorf("%d %d %d", n, pts, p.Chapters())
	}
}
