import { blank, get, set, route } from "./store";
import { refresh } from "./connection";

// Browsing dates should not refetch an unchanged cross-project snapshot.
export function setPlanningDay(planDay: string) {
  const url = new URL(location.href);
  if (planDay) url.searchParams.set("day", planDay);
  else url.searchParams.delete("day");
  history.replaceState(null, "", url);
  set({ planDay });
}
export function go(
  pid = 0,
  tid = 0,
  view = "board",
  replace = false,
  ruleId = 0,
  entryId = 0,
) {
  const q = new URLSearchParams();
  if (pid) q.set("project", String(pid));
  if (entryId) q.set("entry", String(entryId));
  if (ruleId) q.set("rule", String(ruleId));
  if (tid) {
    q.set("task", String(tid));
    if (
      !get().pid &&
      ["today", "waiting", "health", "weekly", "calendar"].includes(get().view)
    )
      q.set("from", get().view);
  }
  const scope = new URLSearchParams(location.search).get("scope");
  if (scope && (q.get("from") === "weekly" || (replace && view === "weekly")))
    q.set("scope", scope);
  if (view !== "board") q.set("view", view === "notes" ? "knowledge" : view);
  if (
    get().planDay &&
    (q.get("from") === "today" ||
      (replace && view === "today") ||
      q.get("from") === "calendar" ||
      (replace && view === "calendar"))
  )
    q.set("day", get().planDay);
  history[replace ? "replaceState" : "pushState"](
    null,
    "",
    q.size ? "/?" + q : "/",
  );
  navigate();
}
function navigate() {
  const r = route();
  set({ ...r, filter: r.pid === get().pid ? get().filter : blank, error: "" });
  void refresh();
}

window.addEventListener("popstate", navigate);
