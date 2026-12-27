import { toast } from "sonner";

import type { Command, Params, Result } from "@/api/commands";
import { post } from "@/api/http";
import type { Move } from "@/domain/board";
import { t, errorText } from "@/locales/strings";

import { applyClaim, readClaim } from "./claims";
import { refresh } from "./connection";
import { go } from "./navigation";
import { get, set } from "./store";
import { recordTicket, rememberUndo, useUndo, session } from "./undoTickets";

// Event handlers can finish here when call() has already shown the error.
// Keep a rejected promise for editors that need to preserve their draft.
export const alreadyReported = () => {};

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
    const { data, taskId, projectId } = get();
    if (taskId && data?.board?.cancelled.some((item) => item.id === taskId))
      go({ projectId });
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
export async function call<K extends Command>(
  op: K,
  params: Params<K>,
  move?: Move,
) {
  if (get().pending) throw new Error("saving");
  const claimToken = "taskId" in params ? readClaim(params.taskId) : undefined;
  set({ pending: true, optimistic: move });
  try {
    const out = await post<Result<K>>(
      op,
      { ...params, claimToken },
      { session },
    );
    recordTicket(op, out.undoKey);
    applyClaim(out);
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
