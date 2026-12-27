import { expect, test } from "@playwright/test";
import { calendarRange } from "@/features/planning/calendarRange";

test("calendar ranges cover full weeks across month and year boundaries", () => {
  const four = calendarRange("2027-02-26", "calMonth");
  expect(four.dates).toHaveLength(28);
  expect(four.end).toBe("2027-03-01");
  const six = calendarRange("2027-05-12", "calMonth");
  expect(six.start).toBe("2027-04-26");
  expect(six.end).toBe("2027-06-07");
  expect(six.dates).toHaveLength(42);
  const week = calendarRange("2027-01-01", "calWeek");
  expect(week.start).toBe("2026-12-28");
  expect(week.end).toBe("2027-01-04");
  expect(calendarRange("2028-02-29", "calDay").end).toBe("2028-03-01");
});
