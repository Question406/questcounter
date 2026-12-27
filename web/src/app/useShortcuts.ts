import { useLayoutEffect } from "react";

import { commands, useLauncher } from "@/state/launcher";
import { undo } from "@/state/mutations";
import { useApp } from "@/state/store";

export function useShortcuts() {
  useLayoutEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === "z"
      ) {
        if (
          e.defaultPrevented ||
          e.isComposing ||
          useApp.getState().auth ||
          (e.target instanceof Element &&
            e.target.closest("input,textarea,select,[contenteditable]")) ||
          document.querySelector(
            '[role="dialog"][data-state="open"]:not(.details),[data-unsaved="true"],[role="menu"]',
          )
        )
          return;
        e.preventDefault();
        if (!e.repeat) void undo();
        return;
      }
      if (
        !(e.metaKey || e.ctrlKey) ||
        e.altKey ||
        e.isComposing ||
        e.key.toLowerCase() !== "k"
      )
        return;
      if (useApp.getState().auth) return;
      e.preventDefault();
      if (e.repeat) return;
      if (useLauncher.getState().commands) {
        commands(false);
        return;
      }
      if (
        document.querySelector(
          '[role="dialog"][data-state="open"]:not(.details),[data-unsaved="true"]',
        )
      )
        return;
      commands(true);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
}
