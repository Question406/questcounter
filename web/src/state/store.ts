import { parseRoute, type Route } from "./routes";
import { create } from "zustand";
import { type Filters, type Move } from "@/domain/board";
import { type Snapshot } from "@/api/snapshot";

type Prefs = {
  compact: boolean;
  owner: boolean;
  reasonLabel: boolean;
  due: boolean;
  width?: number;
  dark: boolean;
};
export const blank = { search: "", status: "", category: "", owner: "" };
type State = Route & {
  data?: Snapshot;
  filter: Filters;
  prefs: Prefs;
  online: boolean;
  pending: boolean;
  optimistic?: Move;
  auth: boolean;
  error: string;
};
function readLayout(): Prefs {
  const defaults: Prefs = {
    compact: false,
    owner: true,
    reasonLabel: true,
    due: true,
    dark: window.matchMedia("(prefers-color-scheme: dark)").matches,
  };
  try {
    const saved = JSON.parse(localStorage.getItem("layout") || "{}");
    return {
      ...defaults,
      ...saved,
      dark: typeof saved.dark === "boolean" ? saved.dark : defaults.dark,
    };
  } catch {
    return defaults;
  }
}

export const useApp = create<State>(() => ({
  ...parseRoute(location.search),
  filter: {
    ...blank,
    search: new URLSearchParams(location.search).get("taskQuery") || "",
  },
  prefs: readLayout(),
  online: false,
  pending: false,
  auth: false,
  error: "",
}));
export const set = useApp.setState;
export const get = useApp.getState;
export function prefer(p: Partial<Prefs>) {
  const prefs = { ...get().prefs, ...p };
  localStorage.setItem("layout", JSON.stringify(prefs));
  set({ prefs });
}
window.addEventListener("storage", (event) => {
  if (event.key === "layout") set({ prefs: readLayout() });
});

export const useDefaultAssignee = () =>
  useApp((s) => s.data?.defaultAssignee ?? "");
