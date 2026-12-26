import { SelectButton, SelectCards, BatchTools, useSelectCard } from "./batch";
import { SavedViews, sortCards, viewName } from "./views";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import {
  Circle,
  Tag,
  AlignLeft,
  AlignJustify,
  MessageSquare,
  CircleDotDashed,
  CircleCheck,
  Ban,
  Search,
  SlidersHorizontal,
  ListFilter,
  Plus,
  X,
  CalendarDays,
  Link2,
  GripVertical,
  UserRound,
  ChevronDown,
} from "lucide-react";
import type { DragEndEvent } from "@dnd-kit/core";
import { toast } from "sonner";
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanItem,
  KanbanOverlay,
} from "@/ui/kanban";
import { Popover } from "radix-ui";
import { Choice, Toggle } from "@/ui/choices";
import { Input } from "@/ui/input";
import { Button } from "@/ui/button";
import { Badge } from "@/ui/badge";
import {
  allTasks,
  type Board,
  type Columns,
  type Move,
  type Status,
  statuses,
  type Task,
} from "@/state/model";
import { blank, prefer, set, useApp } from "@/state/store";
import { go } from "@/state/navigation";
import { Cancelled } from "@/features/tasks/Cancelled";
import { ListChecks } from "lucide-react";
import { t, categoryLabel, dueDate } from "@/locales/strings";
export const icons = {
  TODO: Circle,
  IN_PROGRESS: CircleDotDashed,
  BLOCKED: Ban,
  DONE: CircleCheck,
};
function Filters({ board, create }: { board: Board; create: () => void }) {
  const { filter, prefs } = useApp();
  const tasks = allTasks(board);
  const widthLabel = prefs.width ? prefs.width + "px" : t("autoWidth");
  const controls = {
    status: statuses,
    category: [...new Set(tasks.map((t) => t.category))],
    owner: [...new Set(tasks.map((t) => t.assignee || "~"))],
  };
  const count = Object.values(filter).filter(Boolean).length;
  return (
    <div className="toolbar row wrap">
      <div className="search">
        <Search />
        <Input
          aria-label={t("search")}
          placeholder={t("search")}
          value={filter.search}
          onChange={(e) =>
            set({ filter: { ...filter, search: e.target.value } })
          }
        />
      </div>
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button size="sm" variant="outline">
            <ListFilter />
            {t("filter")}
            {viewName(board, filter) ? (
              <span className="currentView truncate">
                {viewName(board, filter)}
              </span>
            ) : (
              count > 0 && <Badge>{count}</Badge>
            )}
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={7}
            collisionPadding={10}
            className="menuForm filterMenu"
            aria-label={t("filter")}
          >
            <div className="row">
              <b>{t("filter")}</b>
              <span className="grow" />
              <button
                type="button"
                className="link"
                disabled={!count}
                onClick={() => set({ filter: blank })}
              >
                {t("reset")}
              </button>
            </div>
            <Choice
              property
              name="status"
              icon={<CircleDotDashed />}
              value={filter.status}
              onChange={(status) => set({ filter: { ...filter, status } })}
              options={[
                { value: "", label: t("all") },
                ...controls.status.map((k) => {
                  const Icon = icons[k];
                  return {
                    value: k,
                    label: t(k),
                    icon: <Icon className={k} />,
                    detail: String(board.columns[k].length),
                  };
                }),
              ]}
            />
            {(["category", "owner"] as const).map((k) => (
              <Choice
                key={k}
                property
                name={k}
                icon={k === "category" ? <Tag /> : <UserRound />}
                value={filter[k]}
                onChange={(v) => set({ filter: { ...filter, [k]: v } })}
                options={[
                  { value: "", label: t("all") },
                  ...controls[k].map((value) => ({
                    value,
                    label:
                      k === "category"
                        ? categoryLabel(value)
                        : value === "~"
                          ? t("unassigned")
                          : value,
                  })),
                ]}
              />
            ))}
            <Toggle
              label="searchBody"
              icon={<AlignLeft />}
              checked={!!filter.body}
              onChange={(body) => set({ filter: { ...filter, body } })}
            />
            <SavedViews board={board} />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button size="sm" variant="outline">
            <SlidersHorizontal />
            {t("layout")}
            <ChevronDown />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="center"
            sideOffset={7}
            collisionPadding={10}
            className="menuForm layoutMenu"
            aria-label={t("layout")}
          >
            <div className="field">
              <div className="row">
                <label htmlFor="lane-width">{t("width")}</label>
                <span className="grow" />
                {prefs.width && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => prefer({ width: undefined })}
                  >
                    {t("resetWidth")}
                  </button>
                )}
              </div>
              <div className="row">
                <input
                  id="lane-width"
                  style={
                    {
                      "--fill": ((prefs.width ?? 265) - 220) / 2 + "%",
                    } as CSSProperties
                  }
                  aria-valuetext={widthLabel}
                  type="range"
                  min={220}
                  max={420}
                  step="5"
                  value={prefs.width ?? 265}
                  onChange={(e) => prefer({ width: +e.target.value })}
                />
                <output htmlFor="lane-width">{widthLabel}</output>
              </div>
            </div>
            {(
              [
                ["compact", AlignJustify],
                ["owner", UserRound],
                ["due", CalendarDays],
                ["reasonLabel", MessageSquare],
              ] as const
            ).map(([k, Icon]) => (
              <Toggle
                key={k}
                label={k}
                icon={<Icon />}
                checked={prefs[k]}
                onChange={(v) => prefer({ [k]: v })}
              />
            ))}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {count > 0 && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("reset")}
          onClick={() => set({ filter: blank })}
        >
          <X />
        </Button>
      )}
      <span className="grow" />
      {board.status === "ACTIVE" && <SelectButton />}
      {board.status === "ACTIVE" && <Cancelled board={board} />}
      <Button
        disabled={board.status !== "ACTIVE"}
        size="sm"
        className="add"
        onClick={create}
      >
        <Plus />
        {t("newTask")}
      </Button>
    </div>
  );
}
function Face({ task }: { task: Task }) {
  const next = useApp(
    (s) =>
      task.status === "TODO" &&
      !task.waitingFor.length &&
      !s.data?.board?.columns.TODO.some(
        (other) =>
          other.category === task.category &&
          !other.waitingFor.length &&
          other.sortOrder < task.sortOrder &&
          (!other.plannedOwner || other.plannedOwner === task.plannedOwner),
      ),
  );
  const prefs = useApp((s) => s.prefs);
  return (
    <>
      <div className="row">
        <GripVertical className="grip" />
        <span className="mono">#{task.id}</span>
        <span className="grow" />
        <span className="tag" title={task.category}>
          {categoryLabel(task.category)}
        </span>
      </div>
      {next && (
        <small className="claimFlag" title={t("orderHint")}>
          {t("nextClaim")} {task.plannedOwner}
        </small>
      )}
      <div className="card-title">{task.title}</div>
      {(task.itemCount > 0 || task.planDate) && (
        <div className="row muted">
          {task.itemCount > 0 && (
            <span className="row" title={t("sublist")}>
              <ListChecks /> {task.itemDone}/{task.itemCount}
            </span>
          )}
          {task.planDate && (
            <small>
              {t("planOn")} · {dueDate(task.planDate)}
            </small>
          )}
        </div>
      )}
      {task.waitingFor.length > 0 && (
        <div className="row wait">
          <Link2 />
          {t("wait")} {task.waitingFor.map((id) => "#" + id).join(", ")}
        </div>
      )}
      {prefs.reasonLabel && task.blockedReason && (
        <div className="blocked">{task.blockedReason}</div>
      )}
      {(prefs.owner || (prefs.due && task.due)) && (
        <div className="meta row">
          {prefs.owner && (
            <>
              {task.assignee ? (
                <span className="avatar">{Array.from(task.assignee)[0]}</span>
              ) : (
                <UserRound />
              )}
              <span className="truncate">
                {task.assignee || t("unassigned")}
              </span>
            </>
          )}
          <span className="grow" />
          {prefs.due && task.due && (
            <>
              <CalendarDays />
              <time dateTime={task.due}>{dueDate(task.due)}</time>
            </>
          )}
        </div>
      )}
    </>
  );
}
function QuestCard({ task }: { task: Task }) {
  const { selecting, toggle, mark, checked } = useSelectCard(task);
  if (selecting)
    return (
      <button
        type="button"
        className="ticket picking"
        data-task={task.id}
        role="checkbox"
        aria-label={"#" + task.id + " " + task.title}
        aria-checked={checked}
        aria-disabled={task.status === "DONE"}
        onClick={toggle}
      >
        {mark}
        <Face task={task} />
      </button>
    );
  return (
    <KanbanItem
      value={task.id}
      asHandle
      data-task={task.id}
      aria-label={t("drag") + " #" + task.id}
      title={t("keys")}
      className="ticket"
      onClick={() => go(task.projectId, task.id)}
    >
      <Face task={task} />
      <button
        className="sr-only focus:not-sr-only"
        onKeyDown={(e) => e.stopPropagation()}
        aria-label={t("task") + " #" + task.id}
      >
        {t("task")}
      </button>
    </KanbanItem>
  );
}
function Lane({
  lane,
  items,
  hover,
  create,
}: {
  lane: Status;
  items: Task[];
  hover: boolean;
  create: () => void;
}) {
  const Icon = icons[lane];
  const board = useApp((s) => s.data!.board!);
  const hidden = board.columns[lane].length - items.length;
  return (
    <KanbanColumn
      data-lane={lane}
      value={lane}
      className={"lane " + (hover ? "hovering" : "")}
    >
      <div className="laneHeader row">
        <Icon className={lane} />
        <b>{t(lane)}</b>
        <span className="count">{items.length}</span>
        <span className="grow" />
        {hidden > 0 && <small>{t("hiddenCount", { count: hidden })}</small>}
        {board.status === "ACTIVE" && lane === "TODO" && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t("newTask")}
            onClick={create}
          >
            <Plus />
          </Button>
        )}
      </div>
      <div className="pile">
        {items.map((task) => (
          <QuestCard key={task.id} task={task} />
        ))}
        {!items.length && (
          <div className="emptyLane">
            {t(hover ? "drop" : hidden ? "noMatches" : "emptyLane")}
          </div>
        )}
      </div>
    </KanbanColumn>
  );
}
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
  const { prefs, filter: f, optimistic, pending } = useApp();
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
