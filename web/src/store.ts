import { create } from "zustand";
import { toast } from "sonner";
import { t, errorText } from "@/locales/strings";
export const statuses = ["TODO", "IN_PROGRESS", "BLOCKED", "DONE"] as const;
export type Status = (typeof statuses)[number];
export type Task = {
  id: number;
  projectId: number;
  title: string;
  description: string;
  assignee: string;
  due: string;
  category: string;
  status: Status;
  plannedOwner: string;
  planDate: string;
  dayPinned: number;
  dayOrder: number;
  itemCount: number;
  itemDone: number;
  blockedReason: string;
  version: number;
  sortOrder: number;
  waitingFor: number[];
  prerequisites: number[];
};
export type Columns = Record<Status, Task[]>;
export type Note = {
  progressDate: string;
  reviewDate: string;
  supersedes: number | null;
  id: number;
  status: "ACTIVE" | "DRAFT" | "DEPRECATED";
  title: string;
  content: string;
  kind: "CONVENTION" | "DECISION" | "PITFALL" | "TROUBLESHOOTING";
  revision: number;
  sourceTaskId: number;
  sourceCommit: string;
  createdAt: string;
};
export type Project = {
  id: number;
  name: string;
  description: string;
  version: number;
  status: string;
  counts: Record<Status, number>;
  total: number;
  latest?: Note;
};
export type SavedView = {
  id: number;
  version: number;
  name: string;
  filter: string;
};
export type Board = Project & {
  views: SavedView[];
  cancelled: Pick<Task, "id" | "title" | "version">[];
  defaults: string;
  defaultsVersion: number;
  columns: Columns;
  boardVersion: number;
};
export type Log = {
  id: number;
  createdAt: string;
  note: string;
  fromStatus: Status | "";
  toStatus: Status;
};
export type CheckItem = { id: number; title: string; checked: number };
export type Followup = {
  taskId: number;
  projectId: number;
  title: string;
  version: number;
  person: string;
  subject: string;
  firstAt: string;
  followAt: number;
  timezone: string;
  ruleId: number;
};
export type Detail = {
  checklist: CheckItem[];
  followups: Followup[];
  id: number;
  sharedDetails?: boolean;
  history: Log[];
  evidence: {
    id: number;
    summary: string;
    commitRef: string;
    completedAt: string;
    changedFiles: string;
    stage: string;
    verificationResults: {
      name: string;
      result: "PASSED" | "FAILED" | "NOT_RUN";
      detail: string;
    }[];
  }[];
  blocks: {
    id: number;
    detail: string;
    reviewDate: string;
    reasonType: string;
    blockedAt: string;
    blocking: { blockingTaskId: number }[];
  }[];
  acceptance: { id: number; payload: string }[];
};
export type Channel = {
  id: number;
  name: string;
  host: string;
  enabled: number;
  allowed: boolean;
  version: number;
  uses: { name: string; title: string }[];
  defaults: { name: string }[];
};
export type Targets = { board: boolean; channelIds: number[] };
export type Spec = Targets & {
  align?: boolean;
  taskId?: number;
  beforeDays?: number;
  title: string;
  firstAt: string;
  frequency: "once" | "days" | "weekly";
  interval: number;
  localTime: string;
  timezone: string;
  weekdays: number[];
  webhooks?: string[];
};
export type Rule = {
  inboxOnly?: boolean;
  captureId?: number | null;
  captureClosed?: number | null;
  archived: number;
  suspended: number;
  id: number;
  spec: Spec;
  enabled: number;
  version: number;
  nextAt: number | null;
};
export type Delivery = {
  ruleId: number;
  taskId?: number | null;
  id: number;
  title: string;
  projectId: number;
  target: string;
  due: number;
  status: "pending" | "sent" | "skipped" | "sending" | "cancelled";
  attempts: number;
  eventId: string;
  lastResult: string;
  retryAt: number;
};
export type AgendaTask = Pick<
  Task,
  | "projectId"
  | "id"
  | "title"
  | "status"
  | "assignee"
  | "due"
  | "version"
  | "planDate"
  | "dayPinned"
  | "dayOrder"
  | "itemCount"
  | "itemDone"
> & { reviewDate?: string; dependents: number };
export type Review = {
  projectId: number;
  title: string;
  reviewDate: string;
  id: number;
};
export type Snapshot = {
  defaultAssignee?: string;
  agenda?: AgendaTask[];
  followups?: Followup[];
  reviews?: Review[];
  projects: Project[];
  board?: Board;
  notes: Note[];
  detail?: Detail;
  reminders: { rules: Rule[]; deliveries: Delivery[] };
  inbox: Delivery[];
  seen: Delivery[];
  notifications: { channels: Channel[]; available: boolean };
  paused: boolean;
};
export type Move = {
  task: Task;
  status: Status;
  boardVersion: number;
  beforeId?: number;
  afterId?: number;
};
export type Filters = {
  sort?: string;
  body?: boolean;
  search: string;
  status: string;
  category: string;
  owner: string;
};
type Prefs = {
  compact: boolean;
  owner: boolean;
  reasonLabel: boolean;
  due: boolean;
  width?: number;
  dark: boolean;
};
type Route = { pid: number; tid: number; view: string; planDay: string };
export const blank = { search: "", status: "", category: "", owner: "" };
function route(): Route {
  const q = new URLSearchParams(location.search);
  const raw = q.get("day") || "";
  const date = new Date(raw + "T12:00Z");
  return {
    planDay:
      Number.isFinite(+date) &&
      date.getUTCFullYear() > 0 &&
      date.toISOString().slice(0, 10) === raw
        ? raw
        : "",
    pid: Number(q.get("project")),
    tid: Number(q.get("task") || q.get("taskId")),
    view:
      !Number(q.get("project")) &&
      ["today", "waiting", "health", "weekly", "calendar"].includes(
        q.get("view") || "",
      )
        ? q.get("view")!
        : q.get("view") === "knowledge"
          ? "notes"
          : Number(q.get("project")) &&
              ["resources", "experiments", "timeline"].includes(
                q.get("view") || "",
              )
            ? q.get("view")!
            : q.get("view") === "reminders"
              ? "reminders"
              : "board",
  };
}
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
  ...route(),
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
const get = useApp.getState;
export function prefer(p: Partial<Prefs>) {
  const prefs = { ...get().prefs, ...p };
  localStorage.setItem("layout", JSON.stringify(prefs));
  set({ prefs });
}
window.addEventListener("storage", (event) => {
  if (event.key === "layout") set({ prefs: readLayout() });
});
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
let seq = 0,
  stream: EventSource | undefined;
export async function refresh() {
  const n = ++seq,
    { pid, tid } = get();
  try {
    const resp = await fetch(
      "/api/snapshot?" +
        new URLSearchParams({
          project: pid ? String(pid) : "",
          task: tid ? String(tid) : "",
        }),
    );
    const data = await resp.json();
    if (n !== seq) return;
    if (resp.status === 401) {
      stream?.close();
      set({ auth: true });
      return;
    }
    if (!resp.ok) {
      set({ error: data.error });
      return;
    }
    set({ data, auth: false, error: "" });
  } catch {
    if (n === seq) set({ online: false, error: get().data ? "" : "server" });
  }
}
export function connect() {
  stream?.close();
  stream = new EventSource("/api/events");
  stream.onmessage = () => {
    set({ online: true });
    void refresh();
  };
  stream.onerror = () => {
    set({ online: false });
    void refresh();
  };
  void refresh();
}
// Re-open a stream that the browser has permanently closed (e.g. a proxy error).
window.setInterval(() => {
  if (
    !get().auth &&
    stream?.readyState === EventSource.CLOSED &&
    navigator.onLine
  )
    connect();
}, 5000);
window.addEventListener("online", connect);
window.addEventListener("offline", () => {
  stream?.close();
  set({ online: false });
});
window.addEventListener("popstate", navigate);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void refresh();
});
// Only the opaque session and tickets live in the tab. Never put a
// claim, a description or a webhook address in the undo stack.
const session =
  sessionStorage.getItem("undo-session") ||
  Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
sessionStorage.setItem("undo-session", session);
export const useUndo = create<string[]>(() =>
  (sessionStorage.getItem("undo-tickets") || "").split(",").filter(Boolean),
);
function rememberUndo(stack: string[]) {
  sessionStorage.setItem("undo-tickets", stack.join(","));
  useUndo.setState(stack, true);
}
export async function undo() {
  const stack = useUndo.getState();
  const undoKey = stack.at(-1);
  if (get().pending) return;
  if (!undoKey) {
    toast(t("undoEmpty"));
    return;
  }
  try {
    await call("undo", { undoKey });
    rememberUndo(stack.slice(0, -1));
    const { data, tid, pid } = get();
    if (tid && data?.board?.cancelled.some((item) => item.id === tid)) go(pid);
    if (data?.board?.status === "ARCHIVED") go();
    toast.success(t("undoSuccess"));
  } catch (err) {
    if (
      err instanceof Error &&
      ["undoExpired", "conflict", "archived"].includes(err.message)
    )
      rememberUndo(stack.slice(0, -1));
  }
}
export async function call(
  op: string,
  params: Record<string, unknown>,
  move?: Move,
) {
  if (get().pending) throw new Error("saving");
  const key = "claim-" + params.taskId,
    claimToken = localStorage.getItem(key) || undefined;
  set({ pending: true, optimistic: move });
  try {
    const send = () =>
      fetch("/api/call/" + op, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Tracker": "1",
          "X-Undo-Session": session,
        },
        body: JSON.stringify({ ...params, claimToken }),
      });
    // Only replay idempotent creation requests if the response was lost.
    const res = await send().catch((e) => {
      if (params.requestId) return send();
      throw e;
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error);
    if (out.undoKey)
      rememberUndo([...useUndo.getState().slice(-29), out.undoKey]);
    // Do not let a shortcut skip over an irreversible action and undo an unrelated earlier edit.
    else if (
      op !== "undo" &&
      !["check_claim", "preview_rule", "test_channel"].includes(op)
    )
      rememberUndo([]);
    if (out.claimToken)
      localStorage.setItem("claim-" + out.taskId, out.claimToken);
    if (out.taskId && ["DONE", "TODO"].includes(out.status))
      localStorage.removeItem(key);
    return out;
  } catch (e) {
    const code = e instanceof Error ? e.message : "server";
    toast.error(errorText(code));
    throw e;
  } finally {
    await refresh();
    set({ pending: false, optimistic: undefined });
  }
}
export const useDefaultAssignee = () =>
  useApp((s) => s.data?.defaultAssignee ?? "");
export const allTasks = (b: Board) => statuses.flatMap((s) => b.columns[s]);
export function localDate(at = new Date()) {
  return new Date(+at - at.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
