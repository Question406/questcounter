import { create } from "zustand";
import en from "./locales/en.json";
import simplified from "./locales/zh-CN.json";
import traditional from "./locales/zh-TW.json";

export type MessageKey = keyof typeof en;
export const catalogs = {
  en,
  "zh-CN": simplified,
  "zh-TW": traditional,
} satisfies Record<string, typeof en>;
export type Locale = keyof typeof catalogs;
export const locales = Object.keys(catalogs) as Locale[];

/** Read the original numeric preferences as well as named locales. */
function resolveLocale(saved: string | null): Locale {
  if (saved && Object.hasOwn(catalogs, saved)) return saved as Locale;
  if (saved === "0") return "zh-CN";
  if (saved === "1") return "zh-TW";
  if (saved === "2") return "en";
  for (const tag of navigator.languages) {
    if (/^en\b/i.test(tag)) return "en";
    if (/^zh\b/i.test(tag)) {
      return /-(Hant|TW|HK|MO)\b/i.test(tag) ? "zh-TW" : "zh-CN";
    }
  }
  return "en";
}

export const useLocale = create<Locale>(() =>
  resolveLocale(localStorage.getItem("lang")),
);

export function language(locale: Locale) {
  localStorage.setItem("lang", locale);
  useLocale.setState(locale);
}
window.addEventListener("storage", (e) => {
  if (e.key === "lang") useLocale.setState(resolveLocale(e.newValue));
});

/** Replace named tokens in one pass, leaving user-supplied text intact. */
export function t(key: MessageKey, values?: Record<string, string | number>) {
  const text = catalogs[useLocale.getState()][key] ?? en[key];
  return values
    ? text.replace(/\{(\w+)\}/g, (token, name) =>
        Object.hasOwn(values, name) ? String(values[name]) : token,
      )
    : text;
}

export function errorText(code: string) {
  if (code === "timezone") return t("tz");
  if (code === "frequency") return t("errorFrequency");
  return Object.hasOwn(en, code) ? t(code as MessageKey) : t("server");
}

export const categories = [
  "OTHER",
  "TEST",
  "DOC",
  "BACKEND",
  "FRONTEND",
  "INFRA",
] as const;
export function categoryLabel(code: string) {
  const key = categories.find((k) => k === code);
  return key ? t(key) : code;
}

export function historyNote(note: string) {
  switch (note) {
    case "batch_tasks":
    case "undo":
    case "plan_task":
    case "save_check_item":
    case "delete_check_item":
    case "save_followup":
    case "resolve_followup":
    case "prioritize_task":
    case "cancel_task":
    case "restore_task":
    case "create_tasks":
    case "update_task_details":
    case "set_task_dependencies":
    case "claim_task":
    case "claim_next_task":
    case "move_task":
    case "update_task_status":
      return t(note);
    default:
      return note;
  }
}

export function deliveryResult(result: string) {
  switch (result) {
    case "OK":
      return t("deliveryOK");
    case "target disabled":
      return t("targetDisabled");
    case "invalid URL":
      return t("invalidURL");
    case "network error":
      return t("networkError");
    default:
      return result;
  }
}

/** A calendar deadline is independent of the viewer's time zone. */
export function dueDate(iso: string) {
  const day = new Date(iso + "T00:00:00Z");
  return Number.isNaN(+day)
    ? iso
    : day.toLocaleDateString(useLocale.getState(), {
        dateStyle: "medium",
        timeZone: "UTC",
      });
}

export function stamp(value: string | number, timeZone?: string) {
  return new Date(
    typeof value === "string" ? value : value * 1000,
  ).toLocaleString(useLocale.getState(), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  });
}

/** The reminder API numbers weekdays from Sunday (zero). */
export function weekdays() {
  const format = new Intl.DateTimeFormat(useLocale.getState(), {
    weekday: "short",
    timeZone: "UTC",
  });
  return Array.from({ length: 7 }, (_, i) =>
    format.format(Date.UTC(2023, 0, 1 + i)),
  );
}
