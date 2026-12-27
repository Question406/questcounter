import { ApiError, read } from "@/api/http";
import type { Snapshot } from "@/api/snapshot";
import { get, set } from "./store";

let stream: EventSource | undefined;
let pending: AbortController | undefined;
export async function refresh() {
  pending?.abort();
  const request = new AbortController();
  pending = request;
  const { projectId, taskId } = get();
  try {
    const data = await read<Snapshot>(
      "snapshot?" +
        new URLSearchParams({
          project: projectId ? String(projectId) : "",
          task: taskId ? String(taskId) : "",
        }),
      request.signal,
    );
    if (!request.signal.aborted) set({ data, auth: false, error: "" });
  } catch (err) {
    if (request.signal.aborted) return;
    if (err instanceof ApiError) {
      if (err.status === 401) {
        disconnect();
        set({ auth: true, online: false });
      } else set({ error: err.message });
    } else set({ online: false, error: get().data ? "" : "server" });
  }
}
function disconnect() {
  pending?.abort();
  pending = undefined;
  stream?.close();
  stream = undefined;
}

export function connect() {
  disconnect();
  const source = new EventSource("/api/events");
  stream = source;
  function update(online: boolean) {
    // Ignore queued events from an old or unmounted stream.
    if (stream !== source) return;
    set({ online });
    void refresh();
  }
  source.onmessage = () => update(true);
  source.onerror = () => update(false);
  void refresh();
}

export function watchConnection(signal: AbortSignal) {
  connect();
  const timer = window.setInterval(() => {
    if (
      !get().auth &&
      stream?.readyState === EventSource.CLOSED &&
      navigator.onLine
    )
      connect();
  }, 5000);
  window.addEventListener("online", connect, { signal });
  window.addEventListener(
    "offline",
    () => {
      disconnect();
      set({ online: false });
    },
    { signal },
  );
  document.addEventListener(
    "visibilitychange",
    () => {
      if (!document.hidden) void refresh();
    },
    { signal },
  );
  signal.addEventListener(
    "abort",
    () => {
      window.clearInterval(timer);
      disconnect();
    },
    { once: true },
  );
}
