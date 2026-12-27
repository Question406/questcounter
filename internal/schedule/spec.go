// Package schedule computes reminder occurrences on local wall clocks.
package schedule

import (
	"slices"
	"time"
	_ "time/tzdata"

	"github.com/Question406/questcounter/internal/validation"
)

// Spec describes a reminder rule and its delivery destinations.
type Spec struct {
	TaskID     int64    `json:"taskId,omitempty"`
	BeforeDays int      `json:"beforeDays,omitempty"`
	ChannelIDs []int64  `json:"channelIds"`
	Align      bool     `json:"align,omitempty"`
	Title      string   `json:"title"`
	FirstAt    string   `json:"firstAt"` // local wall time, to the minute
	Frequency  string   `json:"frequency"`
	Interval   int      `json:"interval"`
	Weekdays   []int    `json:"weekdays"`
	LocalTime  string   `json:"localTime"`
	Timezone   string   `json:"timezone"`
	Board      bool     `json:"board"`
	Webhooks   []string `json:"webhooks,omitempty"`
}

// Wall is the minute-precision layout used for local reminder times.
const Wall = "2006-01-02T15:04"

// First resolves the initial local time and applies the rule's alignment policy.
func (s Spec) First() time.Time {
	validation.Require(s.Timezone != "" && s.Timezone != "Local", 422, "timezone")
	loc, e := time.LoadLocation(s.Timezone)
	validation.Require(e == nil, 422, "timezone")
	if s.Align && s.Frequency != "once" {
		anchor, err := time.Parse(Wall, s.FirstAt)
		validation.Require(err == nil, 422, "date")
		clock, err := time.Parse("15:04", s.LocalTime)
		validation.Require(err == nil, 422, "date")
		for n := 0; n < 16; n++ {
			step := n
			if s.Frequency == "days" {
				step *= s.Interval
			}
			d := anchor.AddDate(0, 0, step)
			if s.Frequency == "weekly" && !slices.Contains(s.Weekdays, int(d.Weekday())) {
				continue
			}
			t := time.Date(d.Year(), d.Month(), d.Day(), clock.Hour(), clock.Minute(), 0, 0, loc)
			if t.Format(Wall) == d.Format(time.DateOnly)+"T"+s.LocalTime {
				return t
			}
		}
		panic(validation.Error{Status: 422, Code: "date"})
	}
	t, e := time.ParseInLocation(Wall, s.FirstAt, loc)
	validation.Require(e == nil && t.Format(Wall) == s.FirstAt, 422, "date")
	return t
}

// Occurrence searches calendar dates to account for DST. At most two weekly
// cycles or three interval boundaries are needed, even after years offline.
func (s Spec) Occurrence(at int64, forward bool) *int64 {
	first := s.First()
	start := first.Unix()
	if at < start {
		if forward {
			return &start
		}
		return nil
	}
	if s.Frequency == "once" {
		if forward {
			return nil
		}
		return &start
	}
	base := time.Unix(at, 0).In(first.Location())
	civil := func(t time.Time) int64 {
		return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC).Unix() / 86400
	}
	diff := int(civil(base) - civil(first))
	step := 1
	if s.Frequency == "days" {
		step = s.Interval
		diff -= diff % step
	}
	if !forward {
		step = -step
	}
	clock, _ := time.Parse("15:04", s.LocalTime)
	for i := 0; i < 16 && diff >= 0; i, diff = i+1, diff+step {
		day := time.Date(first.Year(), first.Month(), first.Day()+diff, 12, 0, 0, 0, first.Location())
		if s.Frequency == "weekly" && !slices.Contains(s.Weekdays, int(day.Weekday())) {
			continue
		}
		t := time.Date(day.Year(), day.Month(), day.Day(), clock.Hour(), clock.Minute(), 0, 0, day.Location())
		if t.Format("15:04") != s.LocalTime || civil(t)-civil(first) != int64(diff) {
			continue
		}
		ts := t.Unix()
		if ts > start && (ts > at) == forward && (diff > 0 || s.Frequency == "weekly") {
			return &ts
		}
	}
	if !forward {
		return &start
	}
	return nil
}

// Includes checks whether a resolved rule still delivers to a target.
func (s Spec) Includes(target string) bool {
	return target == "board" && s.Board || slices.Contains(s.Webhooks, target)
}

// SameSchedule compares occurrence times independently of the title and destinations.
func (s Spec) SameSchedule(old Spec) bool {
	return s.TaskID == old.TaskID && s.BeforeDays == old.BeforeDays && old.Align == s.Align && old.FirstAt == s.FirstAt && old.Timezone == s.Timezone && old.Frequency == s.Frequency && old.Interval == s.Interval && old.LocalTime == s.LocalTime && slices.Equal(old.Weekdays, s.Weekdays)
}

// ValidateTime normalizes optional clock fields and checks recurrence parameters.
func (s *Spec) ValidateTime() {
	if s.Frequency == "once" && s.LocalTime == "" {
		s.LocalTime = s.First().Format("15:04")
	}
	if s.Weekdays == nil {
		s.Weekdays = []int{}
	}
	_, err := time.Parse("15:04", s.LocalTime)
	validation.Require(err == nil && len(s.LocalTime) == 5, 422, "date")
	validation.Require(s.Frequency == "once" || s.Frequency == "days" && s.Interval >= 1 && s.Interval <= 3650 || s.Frequency == "weekly" && len(s.Weekdays) > 0, 422, "frequency")
	for _, d := range s.Weekdays {
		validation.Require(d >= 0 && d <= 6, 422, "frequency")
	}
}

// Preview returns up to three future occurrences without advancing the stored cursor.
func (s Spec) Preview(at int64) []int64 {
	s.ValidateTime()
	runs := []int64{}
	for len(runs) < 3 {
		next := s.Occurrence(at, true)
		if next == nil {
			break
		}
		at = *next
		runs = append(runs, at)
	}
	return runs
}

// Relative links a rule to a deadline in the chosen zone. The server is authoritative
// even if the form has been open while another client changed the deadline.
func (s *Spec) Relative(due string) {
	d, err := time.Parse(time.DateOnly, due)
	validation.Require(err == nil && s.BeforeDays >= 0 && s.BeforeDays <= 3650, 422, "missingDue")
	s.FirstAt = d.AddDate(0, 0, -s.BeforeDays).Format(time.DateOnly) + "T" + s.LocalTime
	s.Frequency = "once"
	s.Align = true
}
