import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { AgendaTask } from "@/domain/tasks";
import { plus } from "@/lib/dates";
import { useApp } from "@/state/store";
import { distance, moveRange } from "./calendarLayout";

type Drop = ReturnType<typeof moveRange>;
type Gesture = {
  id: number;
  task: AgendaTask;
  x: number;
  y: number;
  offset: number;
  resize: boolean;
  active: boolean;
  drop?: Drop;
};
type Preview = { x: number; y: number; task: AgendaTask; drop?: Drop };
export type StartDrag = (
  event: ReactPointerEvent,
  task: AgendaTask,
  resize?: boolean,
) => void;
function target(x: number, y: number) {
  const el = document.elementFromPoint(x, y);
  if (el?.closest("[data-pool]")) return "";
  const cell = el?.closest<HTMLElement>("[data-drop]");
  if (cell) return cell.dataset.drop;
  const grid = el?.closest<HTMLElement>("[data-week]");
  if (grid?.dataset.week) {
    const rect = grid.getBoundingClientRect();
    return plus(
      grid.dataset.week,
      Math.max(0, Math.min(6, Math.floor(((x - rect.left) * 7) / rect.width))),
    );
  }
  return undefined;
}
export function useCalendarDrag(save: (task: AgendaTask, range: Drop) => void) {
  const current = useRef<Gesture | null>(null);
  const suppress = useRef(false);
  const [preview, set] = useState<Preview>();
  function cancel() {
    current.current = null;
    set(undefined);
  }
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancel();
    };
    window.addEventListener("keydown", key);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", cancel);
    };
  }, []);
  const start: StartDrag = (e, task, resize = false) => {
    if (
      e.button !== 0 ||
      e.pointerType === "touch" ||
      task.status === "DONE" ||
      useApp.getState().pending
    )
      return;
    const date = target(e.clientX, e.clientY);
    const offset =
      task.planDate && date ? Math.max(0, distance(task.planDate, date)) : 0;
    current.current = {
      id: e.pointerId,
      task,
      x: e.clientX,
      y: e.clientY,
      offset,
      resize,
      active: false,
    };
  };
  const handlers = {
    onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
      const g = current.current;
      if (!g || g.id !== e.pointerId) return;
      if (!(e.buttons & 1)) {
        cancel();
        return;
      }
      const { clientX: x, clientY: y } = e;
      if (!g.active) {
        if (Math.hypot(x - g.x, y - g.y) < 5) return;
        g.active = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      const date = target(x, y);
      g.drop =
        date === undefined || (!date && (g.resize || !g.task.planDate))
          ? undefined
          : moveRange(g.task, date, g.offset, g.resize);
      set({ x, y, task: g.task, drop: g.drop });
    },
    onPointerUp(e: ReactPointerEvent) {
      const g = current.current;
      if (!g || g.id !== e.pointerId) return;
      cancel();
      if (!g.active) return;
      suppress.current = true;
      setTimeout(() => (suppress.current = false), 0);
      if (
        g.drop &&
        (g.drop.planDate !== g.task.planDate ||
          g.drop.planEnd !== (g.task.planEnd || ""))
      )
        save(g.task, g.drop);
    },
    onPointerCancel: cancel,
    onClickCapture(e: React.MouseEvent) {
      if (suppress.current) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
  };
  return { handlers, start, preview };
}
