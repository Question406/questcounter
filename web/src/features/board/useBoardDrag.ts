import { useRef, useState } from "react";
import type {
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
} from "@dnd-kit/core";
import { toast } from "sonner";

import { allTasks, type Board, type Columns, type Move } from "@/domain/board";
import type { Status } from "@/domain/tasks";
import { t } from "@/locales/strings";
import { useApp } from "@/state/store";

import { destination, dropMove, type Pickup } from "./drop";

export function useBoardDrag(
  board: Board,
  visible: Columns,
  sorted: boolean,
  request: (move: Move) => void,
) {
  const pending = useApp((s) => s.pending);
  const [hover, setHover] = useState<Status>();
  const origin = useRef<Pickup | null>(null);
  function clear() {
    origin.current = null;
    setHover(undefined);
  }
  function onDragStart({ active }: DragStartEvent) {
    const task = allTasks(board).find((t) => t.id === active.id);
    if (task && !pending)
      origin.current = { task, columns: visible, version: board.boardVersion };
  }
  function onDragOver({ over }: DragOverEvent) {
    setHover(over ? destination(over.id, visible) : undefined);
  }
  function onDragEnd({ over, active }: DragEndEvent) {
    const initial = origin.current;
    clear();
    if (!initial || !over) return;
    const rect = active.rect.current.translated;
    const below =
      !!rect &&
      rect.top + rect.height / 2 > over.rect.top + over.rect.height / 2;
    const move = dropMove(initial, board.boardVersion, over.id, below, sorted);
    if (move === "conflict") toast.error(t(move));
    else if (move === "viewSorted") toast(t(move));
    else if (move) request(move);
  }
  return {
    hover,
    handlers: { onDragStart, onDragOver, onDragEnd, onDragCancel: clear },
  };
}
