import { expect, test } from "@playwright/test";
import { wallTime } from "@/features/reminders/timeZones";

test("reminder wall times follow the selected zone at the scheduled instant", () => {
  const before = new Date("2026-03-08T09:59:00Z");
  const after = new Date("2026-03-08T10:00:00Z");
  expect(wallTime(before, "America/Los_Angeles")).toBe("2026-03-08T01:59");
  expect(wallTime(after, "America/Los_Angeles")).toBe("2026-03-08T03:00");
  expect(wallTime(before, "Pacific/Honolulu")).toBe("2026-03-07T23:59");
  expect(wallTime(after, "Pacific/Honolulu")).toBe("2026-03-08T00:00");
});
