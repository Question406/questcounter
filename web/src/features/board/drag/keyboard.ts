import {
  closestCorners,
  type DroppableContainer,
  getFirstCollision,
  KeyboardCode,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";

const directions = new Set<string>([
  KeyboardCode.Down,
  KeyboardCode.Right,
  KeyboardCode.Up,
  KeyboardCode.Left,
]);

function getIsDirectionCode(code: string): code is KeyboardCode {
  return directions.has(code);
}

export const coordinateGetter: KeyboardCoordinateGetter = (
  event,
  { context },
) => {
  const { active, droppableRects, droppableContainers, collisionRect } =
    context;

  if (getIsDirectionCode(event.code)) {
    event.preventDefault();

    if (!active || !collisionRect) return;

    // Navigate by stable sibling index for variable-height task cards. The
    // overlay may be a few pixels above the source after a layout change.
    const current = context.over?.id ?? active.id;
    const entry = droppableContainers.get(current);
    const sortable = entry?.data.current?.sortable;
    if (
      sortable &&
      (event.code === KeyboardCode.Down || event.code === KeyboardCode.Up)
    ) {
      const next =
        sortable.items[
          sortable.index + (event.code === KeyboardCode.Down ? 1 : -1)
        ];
      const rect = droppableRects.get(next);
      if (!rect) return;
      return {
        x: rect.left,
        y: rect.top + (rect.height - collisionRect.height) / 2,
      };
    }
    const filteredContainers: DroppableContainer[] = [];

    for (const entry of droppableContainers.getEnabled()) {
      if (entry.disabled) continue;

      const rect = droppableRects.get(entry.id);

      if (!rect) continue;

      switch (event.code) {
        case KeyboardCode.Down:
          if (collisionRect.top < rect.top) {
            filteredContainers.push(entry);
          }
          break;
        case KeyboardCode.Up:
          if (collisionRect.top > rect.top) {
            filteredContainers.push(entry);
          }
          break;
        case KeyboardCode.Left:
          if (collisionRect.left >= rect.left + rect.width) {
            filteredContainers.push(entry);
          }
          break;
        case KeyboardCode.Right:
          if (collisionRect.left + collisionRect.width <= rect.left) {
            filteredContainers.push(entry);
          }
          break;
      }
    }

    const collisions = closestCorners({
      active,
      collisionRect: collisionRect,
      droppableRects,
      droppableContainers: filteredContainers,
      pointerCoordinates: null,
    });
    const closestId = getFirstCollision(collisions, "id");

    if (closestId != null) {
      const newDroppable = droppableContainers.get(closestId);
      const newNode = newDroppable?.node.current;
      const newRect = newDroppable?.rect.current;

      if (newNode && newRect) {
        return {
          x: newRect.left,
          y: newRect.top,
        };
      }
    }
  }

  return undefined;
};
