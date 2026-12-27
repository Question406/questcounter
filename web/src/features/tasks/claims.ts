import { useEffect, useState } from "react";
import { type Task } from "@/domain/tasks";

export async function checkClaim(task: Task) {
  if (!["IN_PROGRESS", "BLOCKED"].includes(task.status)) return true;
  const claimToken = localStorage.getItem("claim-" + task.id);
  if (!claimToken) return false;
  const res = await fetch("/api/call/check_claim", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Tracker": "1" },
    body: JSON.stringify({ taskId: task.id, claimToken }),
  });
  if (!res.ok) throw Error("server");
  return !!(await res.json()).valid;
}
export function useClaim(task: Task) {
  const [state, set] = useState<{ version: number; valid: boolean }>();
  useEffect(() => {
    let live = true;
    const refresh = () =>
      void checkClaim(task)
        .then((valid) => {
          if (live) set({ version: task.version, valid });
        })
        .catch(() => {
          if (live) set(undefined);
        });
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      live = false;
      window.removeEventListener("online", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [task.version, task.id, task.status]);
  return state?.version === task.version ? state.valid : undefined;
}
