import { useId, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type Status, type Task } from "@/domain/tasks";
import { cn } from "@/lib/utils";

// Lanes accept drops but stay in workflow order. Only task cards are sortable.
export function DropLane({
  lane,
  items,
  hover,
  children,
}: {
  lane: Status;
  items: Task[];
  hover: boolean;
  children: ReactNode;
}) {
  const { setNodeRef } = useDroppable({ id: lane });
  return (
    <SortableContext items={items} strategy={verticalListSortingStrategy}>
      <div
        ref={setNodeRef}
        data-slot="kanban-column"
        data-lane={lane}
        className={cn(
          "flex size-full flex-col gap-1.5 rounded-lg border bg-muted p-2.5 dark:bg-card lane",
          hover && "hovering",
        )}
      >
        {children}
      </div>
    </SortableContext>
  );
}

export function SortableCard({
  value,
  className,
  ...props
}: ComponentPropsWithoutRef<"div"> & { value: number }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: value });
  const id = useId();
  return (
    <div
      {...attributes}
      {...listeners}
      {...props}
      ref={setNodeRef}
      id={id}
      data-slot="kanban-item"
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-hidden touch-none select-none data-dragging:cursor-grabbing",
        isDragging ? "opacity-50" : "cursor-grab",
        className,
      )}
    />
  );
}
