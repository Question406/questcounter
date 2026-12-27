import type { Receipt } from "@/api/commands";

export function readClaim(taskId: number) {
  return localStorage.getItem("claim-" + taskId) || undefined;
}

// Only a command result can grant a new claim. Shared editing does not.
export function applyClaim({ taskId, claimToken, status }: Receipt) {
  if (!taskId) return;
  const key = "claim-" + taskId;
  if (status === "TODO" || status === "DONE") localStorage.removeItem(key);
  else if (claimToken) localStorage.setItem(key, claimToken);
}
