export function localDate(at = new Date()) {
  return new Date(+at - at.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
