import { create } from "zustand";
import { toast } from "sonner";
import { t } from "./strings";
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
  blockedReason: string;
  version: number;
  sortOrder: number;
  waitingFor: number[];
  prerequisites: number[];
};
export type Columns = Record<Status, Task[]>;
export type Note = {
  id: number;
  status: string;
  title: string;
  content: string;
  kind: string;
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
export type Board = Project & { columns: Columns; boardVersion: number };
export type Log = {
  id: number;
  createdAt: string;
  note: string;
  fromStatus: string;
  toStatus: Status;
};
export type Detail = {
  id: number;
  history: Log[];
  evidence: {
    id: number;
    summary: string;
    commitRef: string;
    completedAt: string;
    changedFiles: string;
    verificationResults: { name: string; result: string; detail: string }[];
  }[];
  blocks: {
    id: number;
    detail: string;
    blockedAt: string;
    blocking: { blockingTaskId: number }[];
  }[];
  acceptance: { id: number; payload: string }[];
};
export type Spec = {
  title: string;
  firstAt: string;
  frequency: string;
  interval: number;
  localTime: string;
  timezone: string;
  weekdays: number[];
  webhooks: string[];
  board: boolean;
};
export type Rule = {
  id: number;
  spec: Spec;
  enabled: number;
  version: number;
  nextAt: number | null;
};
export type Delivery = {
  id: number;
  title: string;
  projectId: number;
  target: string;
  due: number;
  status: string;
  attempts: number;
  eventId: string;
  lastResult: string;
  retryAt: number;
};
export type Snapshot = {
  projects: Project[];
  board?: Board;
  notes: Note[];
  detail?: Detail;
  reminders: { rules: Rule[]; deliveries: Delivery[] };
  inbox: Delivery[];
  paused: boolean;
};
export type Move = {
  task: Task;
  status: Status;
  boardVersion: number;
  beforeId?: number;
  afterId?: number;
};
type Filters = {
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
  width: number;
  dark: boolean;
};
type Route = { pid: number; tid: number; view: string };
export const blank = { search: "", status: "", category: "", owner: "" };
function route(): Route {
  const q = new URLSearchParams(location.search);
  return {
    pid: Number(q.get("project")),
    tid: Number(q.get("task") || q.get("taskId")),
    view:
      q.get("view") === "knowledge"
        ? "notes"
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
  lang: number;
  auth: boolean;
  error: string;
};
export const useApp = create<State>(() => ({
  ...route(),
  filter: {
    ...blank,
    search: new URLSearchParams(location.search).get("taskQuery") || "",
  },
  prefs: {
    compact: false,
    owner: true,
    reasonLabel: true,
    due: true,
    width: 265,
    dark: false,
    ...JSON.parse(localStorage.getItem("layout") || "{}"),
  },
  lang: Number(localStorage.getItem("lang") || 0),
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
export function language(lang: number) {
  localStorage.setItem("lang", String(lang));
  set({ lang });
}
export function go(pid = 0, tid = 0, view = "board", replace = false) {
  const q = new URLSearchParams();
  if (pid) q.set("project", String(pid));
  if (tid) q.set("task", String(tid));
  if (view !== "board") q.set("view", view === "notes" ? "knowledge" : view);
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
export async function call(
  op: string,
  params: Record<string, unknown>,
  move?: Move,
) {
  if (get().pending) throw new Error(t("saving"));
  const key = "claim-" + params.taskId,
    claimToken = localStorage.getItem(key) || undefined;
  set({ pending: true, optimistic: move });
  try {
    const res = await fetch("/api/call/" + op, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Tracker": "1" },
      body: JSON.stringify({ ...params, claimToken }),
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error);
    if (out.claimToken)
      localStorage.setItem("claim-" + out.taskId, out.claimToken);
    if (out.taskId && ["DONE", "TODO"].includes(out.status))
      localStorage.removeItem(key);
    return out;
  } catch (e) {
    const code = e instanceof Error ? e.message : "server";
    toast.error(
      t(
        code === "timezone"
          ? "tz"
          : code === "frequency"
            ? "invalid_week"
            : code === "Failed to fetch"
              ? "server"
              : code,
      ),
    );
    throw e;
  } finally {
    await refresh();
    set({ pending: false, optimistic: undefined });
  }
}
export const allTasks = (b: Board) => statuses.flatMap((s) => b.columns[s]);
export function stamp(v: string | number) {
  return new Date(typeof v === "string" ? v : v * 1000).toLocaleString(
    ["zh-CN", "zh-TW", "en-GB"][get().lang],
    { dateStyle: "medium", timeStyle: "short" },
  );
}
export function localDate(at = new Date()) {
  return new Date(+at - at.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
