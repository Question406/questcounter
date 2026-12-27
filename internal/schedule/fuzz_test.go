package schedule

import (
	"testing"
	"time"

	"github.com/Question406/questcounter/internal/validation"
)

// Only documented input rejections are expected. A different panic is a bug.
func rejectInvalid(t *testing.T) {
	if v := recover(); v != nil {
		if e, ok := v.(validation.Error); !ok || e.Status != 422 {
			t.Fatalf("unexpected rejection: %v", v)
		}
	}
}

func FuzzPreview(f *testing.F) {
	f.Add("2026-03-08T02:30", "02:30", "America/New_York", "days", 1, 0)
	f.Add("2026-11-01T01:30", "01:30", "America/New_York", "weekly", 1, 0)
	f.Add("2028-02-29T08:00", "08:00", "Asia/Shanghai", "days", 2, 1)
	f.Add("2026-01-01T00:00", "", "UTC", "once", 0, 3)
	f.Fuzz(func(t *testing.T, start, clock, zone, freq string, interval, day int) {
		defer rejectInvalid(t)
		if len(start)+len(clock)+len(zone)+len(freq) > 512 {
			return
		}
		rule := Spec{FirstAt: start, LocalTime: clock, Timezone: zone, Frequency: freq, Interval: interval, Weekdays: []int{day}}
		prev := int64(1700000000)
		for _, ts := range rule.Preview(prev) {
			if ts <= prev {
				t.Fatal("non-increasing preview")
			}
			prev = ts
		}
	})
}

func FuzzRelativeDate(f *testing.F) {
	f.Add("2028-03-01", 1)
	f.Add("2026-02-29", 0)
	f.Fuzz(func(t *testing.T, date string, days int) {
		defer rejectInvalid(t)
		s := Spec{LocalTime: "12:00", BeforeDays: days}
		s.Relative(date)
		d, err := time.Parse(time.DateOnly, date)
		if err != nil || days < 0 || days > 3650 || s.FirstAt != d.AddDate(0, 0, -days).Format(time.DateOnly)+"T12:00" {
			t.Fatal("unexpected deadline offset")
		}
	})
}

func BenchmarkReminderPreview(b *testing.B) {
	s := Spec{FirstAt: "2020-01-01T09:00", LocalTime: "09:00", Timezone: "America/New_York", Frequency: "weekly", Weekdays: []int{1, 3, 5}}
	b.ReportAllocs()
	for b.Loop() {
		if len(s.Preview(1800000000)) != 3 {
			b.Fatal("missing reminders")
		}
	}
}
