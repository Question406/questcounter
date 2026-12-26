export function localDate(at = new Date()) {
  return new Date(+at - at.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

// Operate on civil dates. UTC noon never crosses a date boundary during DST.
export function day(iso: string) {
  return new Date(iso + "T12:00Z");
}
export function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}
export function plus(date: string, days: number) {
  const d = day(date);
  d.setUTCDate(d.getUTCDate() + days);
  return Number.isFinite(+d) &&
    d.getUTCFullYear() >= 1 &&
    d.getUTCFullYear() <= 9999
    ? iso(d)
    : "";
}
export function valid(value: string) {
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) && plus(value, 0) === value;
}
export function shift(date: string, offset: number) {
  const d = day(date),
    n = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + offset + 1, 0);
  d.setUTCDate(Math.min(n, d.getUTCDate()));
  return d.getUTCFullYear() > 0 && d.getUTCFullYear() <= 9999 ? iso(d) : date;
}
