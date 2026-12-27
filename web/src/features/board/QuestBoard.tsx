import { useMemo, type CSSProperties } from "react";

import { allTasks, type Board, type Move } from "@/domain/board";
import { statuses } from "@/domain/tasks";
import { useApp } from "@/state/store";

import { BatchTools } from "./BatchTools";
import { visibleColumns } from "./columns";
import { BoardDrag } from "./drag/BoardDrag";
import { Filters } from "./Filters";
import { Lane, Face } from "./Lane";
import { SelectCards } from "./Selection";
import { useBoardDrag } from "./useBoardDrag";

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
        <BoardDrag
          columns={visible}
          {...handlers}
          overlay={(value) => {
            const task = allTasks(board).find((i) => i.id === value);
            return task ? (
              <div className="ticket lifted">
                <Face task={task} />
              </div>
            ) : null;
          }}
        >
          {statuses.map((s) => (
            <Lane
              key={s}
              lane={s}
              items={visible[s]}
              hover={s === hover}
              create={create}
            />
          ))}
        </BoardDrag>
      </div>
    </SelectCards>
  );
}
