import { expect, test } from "@playwright/test";
import { wallTime } from "../src/features/reminders/timeZones";
import { plus, shift, valid } from "../src/lib/dates";

test("planning and reminder dates cross daylight saving and year boundaries by day", () => {
  expect(plus("2026-03-08", 1)).toBe("2026-03-09");
  expect(plus("2026-11-02", -1)).toBe("2026-11-01");
  expect(plus("2027-01-01", -1)).toBe("2026-12-31");
  expect(plus("9999-12-31", 1)).toBe("");
  expect(plus("0001-01-01", -1)).toBe("");
});

test("month navigation clamps the day and rejects impossible typed dates", () => {
  expect(shift("2028-01-31", 1)).toBe("2028-02-29");
  expect(shift("2028-02-29", -12)).toBe("2027-02-28");
  expect(valid("2028-02-29")).toBe(true);
  expect(valid("2027-02-29")).toBe(false);
  expect(valid("2027-2-9")).toBe(false);
});

test("reminder wall times follow the selected zone at the scheduled instant", () => {
  const before = new Date("2026-03-08T09:59:00Z");
  const after = new Date("2026-03-08T10:00:00Z");
  expect(wallTime(before, "America/Los_Angeles")).toBe("2026-03-08T01:59");
  expect(wallTime(after, "America/Los_Angeles")).toBe("2026-03-08T03:00");
  expect(wallTime(before, "Pacific/Honolulu")).toBe("2026-03-07T23:59");
  expect(wallTime(after, "Pacific/Honolulu")).toBe("2026-03-08T00:00");
});
