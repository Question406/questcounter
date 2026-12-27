import { ApiError, read } from "@/api/http";
import type { Snapshot } from "@/api/snapshot";
import { get, set } from "./store";

let seq = 0,
  stream: EventSource | undefined;
export async function refresh() {
  const n = ++seq,
    { projectId, taskId } = get();
  try {
    const data = await read<Snapshot>(
      "snapshot?" +
        new URLSearchParams({
          project: projectId ? String(projectId) : "",
          task: taskId ? String(taskId) : "",
        }),
    );
    if (n === seq) set({ data, auth: false, error: "" });
  } catch (err) {
    if (n !== seq) return;
    if (err instanceof ApiError) {
      if (err.status === 401) {
        stream?.close();
        set({ auth: true });
      } else set({ error: err.message });
    } else set({ online: false, error: get().data ? "" : "server" });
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
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void refresh();
});
