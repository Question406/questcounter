import { useBoardDrag } from "./useBoardDrag";
import { SelectCards } from "./Selection";
import { BatchTools } from "./BatchTools";
import { visibleColumns } from "./columns";
import { useMemo, type CSSProperties } from "react";
import { Kanban, KanbanBoard, KanbanOverlay } from "@/ui/kanban";
import { allTasks, type Board, type Move } from "@/domain/board";
import { type Status, statuses, type Task } from "@/domain/tasks";
import { useApp } from "@/state/store";
import { t } from "@/locales/strings";
import { Lane, Face } from "./Lane";
import { Filters } from "./Filters";

export function QuestBoard({
  board,
  create,
  request,
}: {
  board: Board;
  create: () => void;
  request: (move: Move) => void;
}) {
  const prefs = useApp((s) => s.prefs);
  const f = useApp((s) => s.filter);
  const optimistic = useApp((s) => s.optimistic);
  const visible = useMemo(
    () => visibleColumns(board, f, optimistic),
    [board, f, optimistic],
  );
  const { hover, handlers } = useBoardDrag(board, visible, !!f.sort, request);
  return (
    <SelectCards key={board.id}>
      <BatchTools board={board} visible={visible}>
        <Filters board={board} create={create} />
      </BatchTools>
      <div
        className={"lanes " + (prefs.compact ? "compact" : "")}
        style={
          {
            "--preferred-lane": prefs.width ? prefs.width + "px" : undefined,
          } as CSSProperties
        }
      >
        <Kanban<Task>
          value={visible}
          getItemValue={(i) => i.id}
          getItemLabel={(i) => i.title}
          getColumnLabel={(c) => t(c as Status)}
          {...handlers}
        >
          <KanbanBoard className="gridboard">
            {statuses.map((s) => (
              <Lane
                key={s}
                lane={s}
                items={visible[s]}
                hover={s === hover}
                create={create}
              />
            ))}
          </KanbanBoard>
          <KanbanOverlay dropAnimation={null}>
            {({ value }) => {
              const task = allTasks(board).find((i) => i.id === value);
              return task ? (
                <div className="ticket lifted">
                  <Face task={task} />
                </div>
              ) : null;
            }}
          </KanbanOverlay>
        </Kanban>
      </div>
    </SelectCards>
  );
}
