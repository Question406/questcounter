import { useMemo, useRef } from "react";
import {
  type Active,
  type Announcements,
  type Over,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import type { RefObject } from "react";
import { type Columns } from "@/domain/board";
import { type Status } from "@/domain/tasks";
import { t } from "@/locales/strings";
import { destination } from "../drop";

type Position = { column: Status; index: number; total: number };

function describe(position: Position, sameColumn = false) {
  const place = t("position", {
    index: position.index + 1,
    total: position.total,
  });
  return sameColumn
    ? place
    : t("inColumn", { column: t(position.column), position: place });
}

export function useAnnouncements(
  columns: Columns,
  keyboard: RefObject<boolean>,
) {
  const start = useRef<Position | null>(null);
  const previous = useRef<Position | null>(null);
  return useMemo<Announcements>(() => {
    function label(id: UniqueIdentifier) {
      const lane = destination(id, columns);
      return (
        (lane && columns[lane].find((task) => task.id === id)?.title) ??
        String(id)
      );
    }
    function position(active: Active, over: Over | null): Position | null {
      const source = destination(active.id, columns);
      if (!source) return null;
      const column = (over && destination(over.id, columns)) || source;
      const cards = columns[column];
      const index = cards.findIndex((task) => task.id === over?.id);
      if (column === source)
        return {
          column,
          index:
            index < 0
              ? cards.findIndex((task) => task.id === active.id)
              : index,
          total: cards.length,
        };
      const rect = active.rect.current.translated;
      const below =
        over &&
        rect &&
        rect.top + rect.height / 2 > over.rect.top + over.rect.height / 2;
      return {
        column,
        index: index < 0 ? cards.length : index + (below ? 1 : 0),
        total: cards.length + 1,
      };
    }
    return {
      onDragStart({ active }) {
        const at = position(active, null);
        start.current = previous.current = at;
        const message = at
          ? t("pickedUpAt", { label: label(active.id), place: describe(at) })
          : t("pickedUp", { label: label(active.id) });
        return keyboard.current ? message + " " + t("dragHint") : message;
      },
      onDragOver({ active, over }) {
        const at = position(active, over);
        const last = previous.current;
        if (!at || (last?.column === at.column && last.index === at.index))
          return;
        previous.current = at;
        return t("moving", {
          label: label(active.id),
          place: describe(at, last?.column === at.column),
        });
      },
      onDragEnd({ active, over }) {
        const at = position(active, over);
        return at
          ? t("droppedAt", { label: label(active.id), place: describe(at) })
          : t("dropped", { label: label(active.id) });
      },
      onDragCancel({ active }) {
        const at = start.current;
        return at
          ? t("cancelledAt", { label: label(active.id), place: describe(at) })
          : t("cancelled", { label: label(active.id) });
      },
    };
  }, [columns, keyboard]);
}
