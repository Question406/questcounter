import { useCallback, useRef } from "react";
import {
  closestCenter,
  getFirstCollision,
  pointerWithin,
  rectIntersection,
  type CollisionDetection,
  type UniqueIdentifier,
} from "@dnd-kit/core";

import type { Columns } from "@/domain/board";
import { statuses } from "@/domain/tasks";

// A pointer outside every lane cancels the move. A keyboard drag may
// briefly cross a gap before it reaches the next card.
export function useCollision(columns: Columns) {
  const last = useRef<UniqueIdentifier | null>(null);
  const detect = useCallback<CollisionDetection>(
    (args) => {
      const hits = pointerWithin(args);
      if (args.pointerCoordinates && !hits.length) return [];
      const over = getFirstCollision(
        hits.length ? hits : rectIntersection(args),
        "id",
      );
      if (over == null)
        return last.current === null ? [] : [{ id: last.current }];
      let target = over;
      const lane = statuses.find((s) => s === over);
      if (lane && columns[lane].length) {
        const ids = new Set<UniqueIdentifier>(
          columns[lane].map((item) => item.id),
        );
        const closest = closestCenter({
          ...args,
          droppableContainers: args.droppableContainers.filter((entry) =>
            ids.has(entry.id),
          ),
        });
        target = closest[0]?.id ?? over;
      }
      last.current = target;
      return [{ id: target }];
    },
    [columns],
  );
  return {
    detect,
    reset: () => {
      last.current = null;
    },
  };
}
