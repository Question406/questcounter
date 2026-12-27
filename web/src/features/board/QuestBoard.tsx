import { SelectCards, BatchTools } from "./batch";
import { sortCards } from "./views";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { Kanban, KanbanBoard, KanbanOverlay } from "@/ui/kanban";
import { allTasks, type Board, type Columns, type Move } from "@/domain/board";
import { type Status, statuses, type Task } from "@/domain/tasks";
import { useApp } from "@/state/store";
import { t } from "@/locales/strings";
import { type DragEndEvent } from "@dnd-kit/core";
import { Lane, Face } from "./Lane";
import { Filters } from "./Filters";

function projectMove(b: Board, m?: Move) {
  if (!m || m.task.projectId !== b.id || m.boardVersion !== b.boardVersion)
    return b.columns;
  const out = { ...b.columns },
    from = m.task.status;
  out[from] = out[from].filter((i) => i.id !== m.task.id);
  const target = out[m.status].slice();
  const i = target.findIndex((i) => i.id === (m.beforeId || m.afterId));
  target.splice(i < 0 ? target.length : i + (m.afterId ? 1 : 0), 0, {
    ...m.task,
    status: m.status,
  });
  out[m.status] = target;
  return out;
}
type Pickup = { task: Task; columns: Columns; version: number };
function destination(over: string | number, columns: Columns) {
  return statuses.find(
    (s) => s === over || columns[s].some((i) => i.id === over),
  );
}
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
  const pending = useApp((s) => s.pending);
  const [hover, setHover] = useState<Status>();
  const origin = useRef<Pickup | null>(null);
  const visible = useMemo(() => {
    const all = projectMove(board, optimistic),
      term = f.search.trim().toLowerCase();
    const result = {} as Columns;
    for (const lane of statuses)
      result[lane] = all[lane].filter(
        (i) =>
          (!f.status || i.status === f.status) &&
          (!f.category || i.category === f.category) &&
          (!f.owner || (i.assignee || "~") === f.owner) &&
          (!term ||
            i.title.toLowerCase().includes(term) ||
            (f.body && i.description?.toLowerCase().includes(term)) ||
            ("#" + i.id).includes(term)),
      );
    if (f.sort) for (const lane of statuses) sortCards(result[lane], f.sort);
    return result;
  }, [board, f, optimistic]);
  function clear() {
    origin.current = null;
    setHover(undefined);
  }
  function drop({ over, active }: DragEndEvent) {
    const initial = origin.current;
    clear();
    if (!initial || !over || over.id === active.id) return;
    const { task, version, columns } = initial;
    if (version !== board.boardVersion) {
      toast.error(t("conflict"));
      return;
    }
    const lane = destination(over.id, columns);
    if (!lane) return;
    if (f.sort && lane === task.status) {
      toast(t("viewSorted"));
      return;
    }
    const list = columns[lane];
    const here = list.findIndex((i) => i.id === active.id),
      there = list.findIndex((i) => i.id === over.id);
    const rect = active.rect.current.translated;
    const after =
      here >= 0
        ? here < there
        : !!rect &&
          rect.top + rect.height / 2 > over.rect.top + over.rect.height / 2;
    const anchor =
      there < 0
        ? {}
        : after
          ? { afterId: list[there].id }
          : { beforeId: list[there].id };
    request({ task, status: lane, boardVersion: version, ...anchor });
  }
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
          onDragStart={({ active }) => {
            const task = allTasks(board).find((i) => i.id === active.id);
            if (task && !pending)
              origin.current = {
                task,
                columns: visible,
                version: board.boardVersion,
              };
          }}
          onDragOver={({ over }) =>
            setHover(over ? destination(over.id, visible) : undefined)
          }
          onDragCancel={clear}
          onDragEnd={drop}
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
