export const zoneQuery = () =>
  "timezone=" +
  encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
