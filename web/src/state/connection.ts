import { get, set } from "./store";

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
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void refresh();
});
