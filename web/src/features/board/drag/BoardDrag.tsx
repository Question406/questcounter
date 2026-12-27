// Adapted from Dice UI Kanban (MIT). See NOTICE.md.

import { useId, useRef, useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DndContextProps,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { isKeyboardEvent } from "@dnd-kit/utilities";
import { createPortal } from "react-dom";

import type { Columns } from "@/domain/board";
import { t } from "@/locales/strings";

import { useAnnouncements } from "./announcements";
import { useCollision } from "./collision";
import { coordinateGetter } from "./keyboard";

type Props = Pick<
  DndContextProps,
  "onDragStart" | "onDragOver" | "onDragEnd" | "onDragCancel"
> & {
  columns: Columns;
  children: ReactNode;
  overlay: (id: UniqueIdentifier) => ReactNode;
};

export function BoardDrag({
  columns,
  children,
  overlay,
  onDragStart,
  onDragEnd,
  onDragCancel,
  onDragOver,
}: Props) {
  const [active, setActive] = useState<UniqueIdentifier | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter,
      scrollBehavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    }),
  );
  const { detect, reset } = useCollision(columns);
  const keyboard = useRef(false);
  const announcements = useAnnouncements(columns, keyboard);
  const id = useId();
  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={detect}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: t("keys") },
      }}
      onDragStart={(event) => {
        reset();
        keyboard.current = isKeyboardEvent(event.activatorEvent);
        setActive(event.active.id);
        onDragStart?.(event);
      }}
      onDragOver={onDragOver}
      onDragEnd={(event) => {
        setActive(null);
        onDragEnd?.(event);
      }}
      onDragCancel={(event) => {
        setActive(null);
        onDragCancel?.(event);
      }}
    >
      <div
        className="flex size-full gap-4 flex-row gridboard"
        data-slot="kanban-board"
        data-orientation="horizontal"
        aria-orientation="horizontal"
      >
        {children}
      </div>
      {createPortal(
        <DragOverlay dropAnimation={null} className="cursor-grabbing">
          {active !== null && overlay(active)}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}
