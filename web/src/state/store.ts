import { readLayout, type Prefs } from "./preferences";
import { parseRoute, type Route } from "./routes";
import { create } from "zustand";
import { type Filters, type Move } from "@/domain/board";
import { type Snapshot } from "@/api/snapshot";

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
export function syncLayout(event: StorageEvent) {
  if (event.key === "layout") set({ prefs: readLayout() });
}

export const useDefaultAssignee = () =>
  useApp((s) => s.data?.defaultAssignee ?? "");

export function useActiveProjects() {
  const projects = useApp((s) => s.data?.projects);
  return projects?.filter((project) => project.status === "ACTIVE") ?? [];
}
