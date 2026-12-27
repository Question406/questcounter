import type { Spec } from "@/domain/reminders";
import { plus } from "@/lib/dates";

import { wallTime } from "./timeZones";

type Shortcut = "soon" | "tomorrow" | "workdays" | "eachMon";

export function preset(
  action: Shortcut,
  timezone: string,
  now = new Date(),
): Partial<Spec> {
  const today = wallTime(now, timezone).slice(0, 10);
  if (action === "soon" || action === "tomorrow") {
    const firstAt =
      action === "soon"
        ? wallTime(new Date(+now + 15 * 60 * 1000), timezone)
        : plus(today, 1) + "T09:00";
    return {
      align: true,
      frequency: "once",
      firstAt,
      localTime: firstAt.slice(11),
    };
  }
  return {
    align: true,
    frequency: "weekly",
    weekdays: action === "workdays" ? [1, 2, 3, 4, 5] : [1],
    firstAt: today + "T09:00",
    localTime: "09:00",
  };
}

// Recurring schedules may have an independent first run.
export function updateSchedule(spec: Spec, patch: Partial<Spec>): Spec {
  const next = { ...spec, ...patch };
  if (next.align || next.frequency === "once")
    next.firstAt = next.firstAt.slice(0, 10) + "T" + next.localTime;
  return next;
}

export function timingFields({
  firstAt,
  localTime,
  timezone,
  frequency,
  interval,
  weekdays,
  align,
}: Spec) {
  return {
    firstAt,
    localTime,
    timezone,
    frequency,
    interval,
    weekdays,
    align: !!align,
  };
}
