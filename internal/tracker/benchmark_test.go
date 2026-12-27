package tracker_test

import (
	"path/filepath"
	"testing"

	"github.com/Question406/questcounter/internal/schema"
	"github.com/Question406/questcounter/internal/tracker"
)

// A fixed dataset keeps search and complete board reads comparable across runs.
func BenchmarkBoard10000(b *testing.B) {
	db, err := schema.Board.Open(filepath.Join(b.TempDir(), "board.sqlite"), true)
	if err != nil {
		b.Fatal(err)
	}
	b.Cleanup(func() {
		if err := db.Close(); err != nil {
			b.Error(err)
		}
	})
	_, err = db.Exec(`INSERT INTO project(id,name,normalized_name,created_at,updated_at)
 VALUES(1,'Study','study','2027-01-01','2027-01-01');
 WITH RECURSIVE ids(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM ids WHERE n<10000)
 INSERT INTO task(id,project_id,title,status,category,sort_order,position,created_at,updated_at)
 SELECT n,1,'Experiment '||n,'TODO','FEATURE',n,n,'2027-01-01','2027-01-01' FROM ids`)
	if err != nil {
		b.Fatal(err)
	}
	service := tracker.New(db, tracker.Policy{Paused: true})
	for name, read := range map[string]func(tracker.View) any{
		"search":   func(v tracker.View) any { return v.Search("Experiment 988") },
		"snapshot": func(v tracker.View) any { return v.Project(1).Board() },
	} {
		b.Run(name, func(b *testing.B) {
			b.ReportAllocs()
			for b.Loop() {
				if _, err := service.Read(b.Context(), read); err != nil {
					b.Fatal(err)
				}
			}
		})
	}
}
