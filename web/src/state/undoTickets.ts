import { create } from "zustand";

import type { Command } from "@/api/commands";

// Only the opaque session and tickets live in the tab. Never put a
// claim, a description or a webhook address in the undo stack.
export const session =
  sessionStorage.getItem("undo-session") ||
  Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
sessionStorage.setItem("undo-session", session);
export const useUndo = create<string[]>(() =>
  (sessionStorage.getItem("undo-tickets") || "").split(",").filter(Boolean),
);
export function rememberUndo(stack: string[]) {
  sessionStorage.setItem("undo-tickets", stack.join(","));
  useUndo.setState(stack, true);
}

export function recordTicket(op: Command, ticket?: string) {
  if (ticket) rememberUndo([...useUndo.getState().slice(-29), ticket]);
  // Never cross an irreversible edit when undoing earlier changes.
  else if (op !== "undo" && op !== "test_channel") rememberUndo([]);
}
