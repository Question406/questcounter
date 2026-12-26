import type { MessageKey } from "@/locales/strings";

export const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
export function wallTime(date: Date, tz: string) {
  const f = new Intl.DateTimeFormat("sv-SE", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return f.format(date).replace(" ", "T");
}
export function initialSchedule() {
  const firstAt = wallTime(new Date(Date.now() + 3600000), zone);
  return {
    firstAt,
    timezone: zone,
    localTime: firstAt.slice(11),
    interval: 1,
    frequency: "once" as const,
    weekdays: [1],
    align: true,
  };
}

export const cityNames: Record<string, MessageKey> = {
  "Asia/Shanghai": "zoneShanghai",
  "Asia/Taipei": "zoneTaipei",
  "Asia/Hong_Kong": "zoneHongKong",
  "Asia/Singapore": "zoneSingapore",
  "Asia/Tokyo": "zoneTokyo",
  "Australia/Sydney": "zoneSydney",
  "Pacific/Honolulu": "zoneHonolulu",
  "America/Los_Angeles": "zoneLosAngeles",
  "America/New_York": "zoneNewYork",
  "America/Chicago": "zoneChicago",
  "America/Vancouver": "zoneVancouver",
  "America/Toronto": "zoneToronto",
  "Europe/London": "zoneLondon",
  "Europe/Berlin": "zoneBerlin",
  "Europe/Paris": "zoneParis",
};
