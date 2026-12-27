import { blank, get, set } from "./store";
import { refresh } from "./connection";
import { type Destination, parseRoute, routeURL, afterTask } from "./routes";

function replaceParam(name: string, value: string) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(name, value);
  else url.searchParams.delete(name);
  history.replaceState(null, "", url);
}

// Browsing dates and report scopes leaves the global snapshot valid.
export function setPlanningDay(planDay: string) {
  replaceParam("day", planDay);
  set({ planDay });
}
export function setReportScope(scope: number) {
  replaceParam("scope", scope ? String(scope) : "");
  set({ scope });
}
export function go(target: Destination = {}) {
  const url = routeURL(get(), target);
  history[target.replace ? "replaceState" : "pushState"](null, "", url);
  navigate();
}
export function closeTask() {
  go(afterTask(get()));
}
export function navigate() {
  const r = parseRoute(location.search);
  set({
    ...r,
    filter: r.projectId === get().projectId ? get().filter : blank,
    error: "",
  });
  void refresh();
}
window.addEventListener("popstate", navigate);
