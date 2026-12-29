import { plus, shift } from "@/lib/dates";

export const modes = ["calDay", "calWeek", "calMonth", "timeline"] as const;
const monday = (date: string) =>
  plus(date, -((new Date(date + "T12:00Z").getUTCDay() + 6) % 7));

// The calendar API expects a Monday-aligned grid and an exclusive end.
export function calendarRange(day: string, mode: (typeof modes)[number]) {
  const month = mode === "calMonth",
    week = mode === "calWeek" || mode === "timeline",
    first = day.slice(0, 8) + "01";
  const start = month ? monday(first) : week ? monday(day) : day;
  const days = month
    ? plus(start, 28) === shift(first, 1)
      ? 28
      : plus(start, 35) >= shift(first, 1)
        ? 35
        : 42
    : week
      ? 7
      : 1;
  const dates = Array.from({ length: days }, (_, i) => plus(start, i));
  return { month, week, first, start, dates, end: plus(start, days) };
}
