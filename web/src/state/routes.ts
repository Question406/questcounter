const personalViews = [
  "today",
  "waiting",
  "health",
  "weekly",
  "calendar",
] as const;
const projectViews = [
  "board",
  "timeline",
  "notes",
  "reminders",
  "experiments",
  "resources",
] as const;
export type PersonalView = (typeof personalViews)[number];
export type ProjectView = (typeof projectViews)[number];
export type View = PersonalView | ProjectView;
export type Route = {
  projectId: number;
  taskId: number;
  view: View;
  ruleId: number;
  entryId: number;
  from?: PersonalView;
  planDay: string;
  scope: number;
};
export type Destination = Partial<
  Pick<Route, "projectId" | "taskId" | "view" | "ruleId" | "entryId">
> & { replace?: boolean };

function id(raw: string | null) {
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}
function day(raw: string | null) {
  if (!raw) return "";
  const date = new Date(raw + "T12:00Z");
  return Number.isFinite(+date) &&
    date.getUTCFullYear() > 0 &&
    date.toISOString().slice(0, 10) === raw
    ? raw
    : "";
}
function personal(value: string | null) {
  return personalViews.find((view) => view === value);
}

export function parseRoute(search: string): Route {
  const query = new URLSearchParams(search);
  const projectId = id(query.get("project"));
  const view = query.get("view");
  const projectView =
    view === "knowledge" ? "notes" : projectViews.find((key) => key === view);
  return {
    projectId,
    taskId: id(query.get("task") || query.get("taskId")),
    entryId: id(query.get("entry")),
    ruleId: id(query.get("rule")),
    scope: id(query.get("scope")),
    view: (projectId ? projectView : personal(view)) ?? "board",
    from: personal(query.get("from")),
    planDay: day(query.get("day")),
  };
}

// Keep the originating day or report scope across task detail round trips.
export function routeURL(current: Route, target: Destination) {
  const {
    projectId,
    entryId,
    ruleId,
    taskId,
    view = "board",
    replace,
  } = target;
  const q = new URLSearchParams();
  if (projectId) q.set("project", String(projectId));
  if (entryId) q.set("entry", String(entryId));
  if (ruleId) q.set("rule", String(ruleId));
  const from =
    taskId && !current.projectId ? personal(current.view) : undefined;
  if (taskId) q.set("task", String(taskId));
  if (from) q.set("from", from);
  const returning = from ?? (replace ? view : undefined);
  if (returning === "weekly" && current.scope)
    q.set("scope", String(current.scope));
  if (view !== "board") q.set("view", view === "notes" ? "knowledge" : view);
  if (current.planDay && (returning === "calendar" || returning === "today"))
    q.set("day", current.planDay);
  return q.size ? "/?" + q : "/";
}

export function afterTask(route: Route): Destination {
  if (route.from) return { view: route.from, replace: true };
  return {
    projectId: route.projectId,
    view: route.view,
    replace: true,
    entryId: route.view === "experiments" ? route.entryId : undefined,
  };
}
