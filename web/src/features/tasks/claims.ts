import { useEffect, useState } from "react";

import { post } from "@/api/http";
import type { Task } from "@/domain/tasks";
import { readClaim } from "@/state/claims";

export async function checkClaim(task: Task, signal?: AbortSignal) {
  if (!["IN_PROGRESS", "BLOCKED"].includes(task.status)) return true;
  const claimToken = readClaim(task.id);
  if (!claimToken) return false;
  const result = await post<{ valid: boolean }>(
    "check_claim",
    {
      taskId: task.id,
      claimToken,
    },
    { signal },
  );
  return result.valid;
}
export function useClaim(task: Task) {
  const [state, set] = useState<{
    id: number;
    version: number;
    valid: boolean;
  }>();
  useEffect(() => {
    let current: AbortController | undefined;
    const refresh = () => {
      current?.abort();
      const controller = new AbortController();
      current = controller;
      void checkClaim(task, controller.signal)
        .then((valid) => {
          if (!controller.signal.aborted)
            set({ id: task.id, version: task.version, valid });
        })
        .catch(() => {
          if (!controller.signal.aborted) set(undefined);
        });
    };
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      current?.abort();
      window.removeEventListener("online", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [task.version, task.id, task.status]);
  return state?.id === task.id && state.version === task.version
    ? state.valid
    : undefined;
}
