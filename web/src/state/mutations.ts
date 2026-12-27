import { create } from "zustand";
import { toast } from "sonner";
import { t, errorText } from "@/locales/strings";
import { type Move } from "@/domain/board";
import { get, set } from "./store";
import { go } from "./navigation";
import { refresh } from "./connection";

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
