import { localDate, plus } from "@/lib/dates";
import { useState, useEffect, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleDot,
  Clock3,
  Ellipsis,
  GripVertical,
  ListChecks,
  MessagesSquare,
  Minus,
  Pin,
  Plus,
  Search,
  Sun,
  Timer,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/dropdown-menu";
import { Button } from "@/ui/button";
import { type AgendaTask, type Followup } from "@/domain/tasks";
import { go, setPlanningDay } from "@/state/navigation";
import { useApp } from "@/state/store";
import {
  t,
  dueDate,
  stamp,
  useLocale,
  type MessageKey,
} from "@/locales/strings";
import { plan, ActionIcon, FollowActions } from "./TaskPlan";
import "./daily.css";

function Section({
  title,
  count,
  children,
}: {
  title: MessageKey;
  count: number;
  children: ReactNode;
}) {
  return (
    <section className="dailyGroup">
      <h2>
        {t(title)}
        <span>{count}</span>
      </h2>
      {children}
    </section>
  );
}

function FollowRows({
  rows,
  title,
  now,
}: {
  rows: Followup[];
  title: MessageKey;
  now: number;
}) {
  const projects = useApp((s) => s.data!.projects);
  if (!rows.length) return null;
  return (
    <Section title={title} count={rows.length}>
      {rows.map((f) => (
        <div className="dailyItem feedbackRow" key={f.ruleId}>
          <button
            className="openDaily"
            onClick={() => go({ projectId: f.projectId, taskId: f.taskId })}
          >
            <span className="initial">{Array.from(f.person)[0]}</span>
            <span className="dailyText">
              <strong>
                {f.person} <span>·</span> {f.subject}
              </strong>
              <small>
                {projects.find((p) => p.id === f.projectId)?.name} / #{f.taskId}{" "}
                {f.title}
              </small>
            </span>
          </button>
          <small className={f.followAt <= now ? "late" : ""} title={f.timezone}>
            <Clock3 />
            {stamp(f.followAt)}
          </small>
          <FollowActions item={f} />
        </div>
      ))}
    </Section>
  );
}

function DayRow({
  task,
  day,
  project,
  above,
  below,
}: {
  task: AgendaTask;
  day: string;
  project: string;
  above?: AgendaTask;
  below?: AgendaTask;
}) {
  const picked = task.planDate === day;
  const busy = useApp((s) => s.pending);
  const [target, hover] = useState(false);
  const pinned = !!task.dayPinned;
  const today = localDate().slice(0, 10);
  function move(up: boolean) {
    const anchor = up ? above : below;
    if (!anchor) return;
    void plan(task, day, up ? { beforeId: anchor.id } : { afterId: anchor.id });
  }
  return (
    <div
      className={"dailyItem" + (target ? " dropTarget" : "")}
      onDragOver={(e) => {
        if (picked && e.dataTransfer.types.includes("application/qc-task")) {
          e.preventDefault();
          hover(true);
        }
      }}
      onDragLeave={() => hover(false)}
      onDrop={(e) => {
        e.preventDefault();
        hover(false);
        if (!picked) return;
        const id = Number(e.dataTransfer.getData("application/qc-task"));
        const other = useApp.getState().data?.agenda?.find((x) => x.id === id);
        if (other && id !== task.id && other.planDate === day) {
          const rect = e.currentTarget.getBoundingClientRect();
          void plan(other, day, {
            pinned,
            ...(e.clientY > rect.top + rect.height / 2
              ? { afterId: task.id }
              : { beforeId: task.id }),
          });
        }
      }}
    >
      {picked && (
        <span
          className="dayGrip"
          draggable
          title={t("drag")}
          onDragStart={(e) => {
            e.dataTransfer.setData("application/qc-task", String(task.id));
            e.dataTransfer.effectAllowed = "move";
          }}
        >
          <GripVertical />
        </span>
      )}
      <button
        className="openDaily"
        onClick={() => go({ projectId: task.projectId, taskId: task.id })}
        onKeyDown={(e) => {
          if (picked && e.altKey && ["ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            move(e.key === "ArrowUp");
          }
        }}
      >
        <span title={t(task.status)} className={"dayStatus " + task.status}>
          {task.status === "IN_PROGRESS" ? (
            <CircleDot />
          ) : task.status === "BLOCKED" ? (
            <Timer />
          ) : (
            <Circle />
          )}
        </span>
        <span className="dailyText">
          <strong>{task.title}</strong>
          <small>
            {project} <span>·</span> #{task.id}
            {task.itemCount > 0 && (
              <>
                {" "}
                <ListChecks /> {task.itemDone}/{task.itemCount}
              </>
            )}
          </small>
        </span>
      </button>
      {task.due ? (
        <small className={task.due < today ? "late" : ""} title={t("due")}>
          <CalendarDays />
          {dueDate(task.due)}
        </small>
      ) : task.planDate && !picked ? (
        <small title={t("planOn")}>{dueDate(task.planDate)}</small>
      ) : null}
      {picked ? (
        <div className="dayActions">
          <ActionIcon
            label={pinned ? "unpinDay" : "pinDay"}
            active={pinned}
            click={() => void plan(task, day, { pinned: !pinned })}
          >
            <Pin />
          </ActionIcon>
          <ActionIcon
            label={day === today ? "planTomorrow" : "dayLater"}
            click={() => void plan(task, plus(day, 1))}
          >
            <ChevronRight />
          </ActionIcon>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="actionIcon"
                aria-label={t("dayOptions")}
                disabled={busy}
              >
                <Ellipsis />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem disabled={!above} onSelect={() => move(true)}>
                <ArrowUp />
                {t("dayUp")}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!below} onSelect={() => move(false)}>
                <ArrowDown />
                {t("dayDown")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void plan(task, "")}>
                <Minus />
                {t("unplan")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : (
        <ActionIcon
          label={day === today ? "planToday" : "addPlan"}
          click={() => void plan(task, day)}
        >
          <Plus />
        </ActionIcon>
      )}
    </div>
  );
}

export default function Daily({ waiting }: { waiting: boolean }) {
  const data = useApp((s) => s.data!);
  const locale = useLocale();
  const [now, tick] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);
  const today = localDate(new Date(now)).slice(0, 10);
  const day = useApp((s) => s.planDay) || today;
  const [filter, setFilter] = useState("");
  const open = (data.agenda ?? []).filter((x) => x.status !== "DONE");
  const byProject = (id: number) =>
    data.projects.find((p) => p.id === id)?.name || "";
  const planned = open
    .filter((x) => x.planDate === day)
    .sort(
      (a, b) =>
        b.dayPinned - a.dayPinned || a.dayOrder - b.dayOrder || a.id - b.id,
    );
  const rest = open.filter((x) => x.planDate !== day);
  const overdue = rest.filter((x) => x.due && x.due <= day);
  const earlier = rest.filter(
    (x) => x.planDate && x.planDate < day && !overdue.includes(x),
  );
  const forecast = rest.filter(
    (x) => x.planDate && x.planDate > day && !overdue.includes(x),
  );
  const follow = data.followups || [];
  const due = follow.filter((f) => f.followAt <= now / 1000);
  const upcoming = follow.filter((f) => f.followAt > now / 1000);
  const visible = rest
    .filter((x) =>
      (x.title + " #" + x.id + " " + byProject(x.projectId))
        .toLowerCase()
        .includes(filter.toLowerCase().trim()),
    )
    .sort(
      (a, b) =>
        Number(b.status === "IN_PROGRESS") - Number(a.status === "IN_PROGRESS"),
    );
  const header = new Date(day + "T12:00").toLocaleDateString(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const [expanded, choose] = useState(
    !planned.length && !earlier.length && !overdue.length,
  );
  function rows(list: AgendaTask[]) {
    return list.map((x, i) => (
      <DayRow
        key={x.id}
        task={x}
        day={day}
        project={byProject(x.projectId)}
        above={list[i - 1]?.dayPinned === x.dayPinned ? list[i - 1] : undefined}
        below={list[i + 1]?.dayPinned === x.dayPinned ? list[i + 1] : undefined}
      />
    ));
  }
  function change(v: string) {
    if (!v) return;
    setPlanningDay(v === today ? "" : v);
    choose(false);
    setFilter("");
  }
  return (
    <div className="dailyScroll">
      <div className="dailyPage">
        <div className="dailyHeading">
          <h1>
            {waiting ? <MessagesSquare /> : <Sun />}
            {waiting
              ? t("waitingList")
              : day === today
                ? t("dayPlan")
                : dueDate(day)}
          </h1>
          {!waiting && (
            <div className="dayNav">
              <ActionIcon label="dayPrev" click={() => change(plus(day, -1))}>
                <ChevronLeft />
              </ActionIcon>
              <button onClick={() => change(today)}>{t("today")}</button>
              <ActionIcon label="dayAfter" click={() => change(plus(day, 1))}>
                <ChevronRight />
              </ActionIcon>
            </div>
          )}
        </div>
        {waiting ? (
          <>
            {!follow.length && (
              <p className="dayBlank">
                <MessagesSquare />
                {t("followEmpty")}
              </p>
            )}
            <FollowRows rows={due} title="followLate" now={now / 1000} />
            <FollowRows rows={upcoming} title="followNext" now={now / 1000} />
          </>
        ) : (
          <>
            <div className="dailySummary">
              <span>{header}</span>
              <span className="grow" />
              <Button
                variant="outline"
                size="sm"
                onClick={() => choose(!expanded)}
              >
                <CalendarPlus />
                {t(expanded ? "pickDone" : "dayPick")}
              </Button>
            </div>
            {planned.length > 0 ? (
              <Section title="dayList" count={planned.length}>
                {rows(planned)}
              </Section>
            ) : (
              <p className="dayPrompt">{t("dayEmpty")}</p>
            )}
            {expanded && (
              <section className="dailyChooser">
                <div className="dayFind">
                  <Search />
                  <input
                    aria-label={t("daySearch")}
                    placeholder={t("daySearch")}
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  />
                  {filter && (
                    <ActionIcon label="clearSearch" click={() => setFilter("")}>
                      <X />
                    </ActionIcon>
                  )}
                </div>
                <Section title="dayOpen" count={visible.length}>
                  {rows(visible)}
                  {!visible.length && (
                    <p className="dayPrompt">{t("dayNoTasks")}</p>
                  )}
                </Section>
              </section>
            )}
            {!expanded && (
              <>
                {!!overdue.length && (
                  <Section
                    title={day === today ? "dayDue" : "dueByPlan"}
                    count={overdue.length}
                  >
                    {rows(overdue)}
                  </Section>
                )}
                {!!earlier.length && (
                  <Section title="carry" count={earlier.length}>
                    {rows(earlier)}
                  </Section>
                )}
                {!!forecast.length && (
                  <Section title="dayNext" count={forecast.length}>
                    {rows(forecast)}
                  </Section>
                )}
              </>
            )}
            <FollowRows
              title="followToday"
              rows={follow.filter(
                (f) =>
                  localDate(new Date(f.followAt * 1000)).slice(0, 10) <= day,
              )}
              now={now / 1000}
            />
          </>
        )}
      </div>
    </div>
  );
}
