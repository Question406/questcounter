import { test, expect } from "@playwright/test";
import type { Spec } from "@/domain/reminders";
import {
  preset,
  updateSchedule,
  timingFields,
} from "@/features/reminders/recurrence";

test("shortcuts use the selected zone for local dates and elapsed time for a short delay", () => {
  const now = new Date("2027-03-14T09:55:00Z");
  expect(preset("soon", "America/Los_Angeles", now)).toMatchObject({
    firstAt: "2027-03-14T03:10",
    localTime: "03:10",
  });
  expect(preset("tomorrow", "Pacific/Honolulu", now)).toMatchObject({
    firstAt: "2027-03-14T09:00",
  });
  expect(preset("workdays", "Asia/Shanghai", now).weekdays).toEqual([
    1, 2, 3, 4, 5,
  ]);
  expect(preset("eachMon", "UTC", now).weekdays).toEqual([1]);
});

test("custom first runs survive schedule edits until alignment or a one-off rule is selected", () => {
  const rule: Spec = {
    board: true,
    channelIds: [],
    title: "Note",
    weekdays: [2],
    timezone: "UTC",
    frequency: "weekly",
    align: false,
    interval: 1,
    localTime: "11:00",
    firstAt: "2027-05-18T08:00",
  };
  const next = updateSchedule(rule, { localTime: "10:30" });
  expect(next.firstAt).toEqual(rule.firstAt);
  expect(updateSchedule(next, { align: true }).firstAt).toEqual(
    "2027-05-18T10:30",
  );
  expect(updateSchedule(next, { frequency: "once" }).firstAt).toEqual(
    "2027-05-18T10:30",
  );
  expect(timingFields({ ...next, title: "Review", channelIds: [8] })).toEqual(
    timingFields(next),
  );
  expect(rule.localTime).toEqual("11:00");
});
