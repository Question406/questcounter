package schedule

import (
	"testing"
	"time"
)

func want[T comparable](t *testing.T, got, expected T) {
	t.Helper()
	if got != expected {
		t.Fatalf("got %v want %v", got, expected)
	}
}
func ts(s string) int64 {
	v, e := time.Parse(time.RFC3339, s)
	if e != nil {
		panic(e)
	}
	return v.Unix()
}
func TestWallClock(t *testing.T) {
	s := Spec{Frequency: "days", Interval: 1, FirstAt: "2026-03-07T08:00", LocalTime: "08:00", Timezone: "America/New_York"}
	want(t, *s.Occurrence(ts("2026-03-07T13:00:00Z"), true), ts("2026-03-08T12:00:00Z"))
	s.LocalTime = "02:30"
	want(t, *s.Occurrence(s.First().Unix(), true), ts("2026-03-09T06:30:00Z"))
	s.Frequency = "weekly"
	s.Weekdays = []int{1, 3}
	s.Timezone = "UTC"
	want(t, *s.Occurrence(ts("2027-01-07T00:00:00Z"), false), ts("2027-01-06T02:30:00Z"))
	want(t, *s.Occurrence(ts("2027-01-07T00:00:00Z"), true), ts("2027-01-11T02:30:00Z"))
}
