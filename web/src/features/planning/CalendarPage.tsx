import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { AgendaSnapshot } from "@/api/snapshot";
import type { AgendaTask } from "@/domain/tasks";
import { day as civil, localDate, plus, shift } from "@/lib/dates";
import { zoneQuery } from "@/lib/zoneQuery";
import { useLocale, t, dueDate } from "@/locales/strings";
import { PageStatus } from "@/shared/pages/PageStatus";
import { usePageQuery } from "@/shared/pages/usePageQuery";
import { capture } from "@/state/launcher";
import { call, alreadyReported, undo } from "@/state/mutations";
import { useUndo } from "@/state/undoTickets";
import { setPlanningDay } from "@/state/navigation";
import { useActiveProjects, useApp } from "@/state/store";
import { Sheet, SheetContent, SheetTitle } from "@/ui/sheet";
import { CalendarAgenda, Week, Month, Timeline } from "./CalendarAgenda";
import { CalendarContext, shortDate } from "./CalendarCard";
import {
  CalendarToolbar,
  ProjectFilter,
  ShowDone,
  type Mode,
} from "./CalendarToolbar";
import { CalendarPool } from "./CalendarPool";
import { ScheduleTask, type SaveRange } from "./ScheduleTask";
import type { CalendarEvent } from "./calendarEvents";
import { planned, type Item } from "./calendarLayout";
import { calendarRange, modes } from "./calendarRange";
import { useCalendarDrag } from "./useCalendarDrag";
import "./calendar.css";

const small = window.matchMedia("(max-width: 820px)");
function subscribe(fn: () => void) {
  small.addEventListener("change", fn);
  return () => small.removeEventListener("change", fn);
}
export default function CalendarPage({
  data,
  openMenu,
}: {
  data: AgendaSnapshot;
  openMenu: () => void;
}) {
  const locale = useLocale();
  const [today, setToday] = useState(() => localDate().slice(0, 10));
  useEffect(() => {
    const id = setInterval(() => setToday(localDate().slice(0, 10)), 60000);
    return () => clearInterval(id);
  }, []);
  const date = useApp((s) => s.planDay) || today;
  const projects = useActiveProjects();
  const compact = useSyncExternalStore(subscribe, () => small.matches);
  const [collapsed, collapse] = useState(
    () => sessionStorage.getItem("calendar-collapsed") === "1",
  );
  const [drawer, show] = useState(false);
  const [hide, done] = useState(
    () => sessionStorage.getItem("calendar-hide") === "1",
  );
  const [mode, setMode] = useState<Mode>(
    () =>
      modes.find((m) => m === sessionStorage.getItem("calendar-view")) ||
      "calWeek",
  );
  const [selection, setSelection] = useState(() =>
    (sessionStorage.getItem("calendar-project") || "")
      .split(",")
      .map(Number)
      .filter(Boolean),
  );
  const [editing, edit] = useState<AgendaTask>();
  const selected = selection.filter((id) => projects.some((p) => p.id === id));
  function filter(ids: number[]) {
    const value = ids.length === projects.length && ids.length > 1 ? [] : ids;
    setSelection(value);
    sessionStorage.setItem("calendar-project", value.join(","));
  }
  function toggle() {
    sessionStorage.setItem("calendar-hide", hide ? "0" : "1");
    done(!hide);
  }
  function rail(on: boolean) {
    collapse(!on);
    sessionStorage.setItem("calendar-collapsed", on ? "0" : "1");
  }
  function change(m: Mode) {
    setMode(m);
    sessionStorage.setItem("calendar-view", m);
  }
  const visible = projects.filter(
    (p) => !selected.length || selected.includes(p.id),
  );
  const byId = new Map(visible.map((p) => [p.id, p]));
  const { dates, start, end, month, week, first } = calendarRange(date, mode);
  const page = usePageQuery<CalendarEvent[]>(
    "calendar?start=" + start + "&end=" + end + "&" + zoneQuery(),
    true,
  );
  const tasks = data.agenda.filter(
    (x) => byId.has(x.projectId) && (!hide || x.status !== "DONE"),
  );
  const pool = tasks
    .filter((x) => !x.planDate && x.status !== "DONE")
    .sort((a, b) => (a.due || "z").localeCompare(b.due || "z") || a.id - b.id)
    .map((x) => planned(x, byId.get(x.projectId)!));
  // The snapshot supplies task versions for edits. Reminders and review events
  // come from the calendar query, which expands recurrence in the viewer's zone.
  const items: Item[] = tasks
    .filter(
      (x) =>
        x.planDate && x.planDate < end && (x.planEnd || x.planDate) >= start,
    )
    .sort(
      (a, b) =>
        b.dayPinned - a.dayPinned || a.dayOrder - b.dayOrder || a.id - b.id,
    )
    .map((x) => planned(x, byId.get(x.projectId)!));
  const followups = new Set(data.followups?.map((x) => x.ruleId));
  const completed = new Set(
    data.agenda.filter((x) => x.status === "DONE").map((x) => x.id),
  );
  for (const e of page.value ?? []) {
    const project = byId.get(e.projectId);
    if (
      !project ||
      e.kind === "planDate" ||
      (hide && (e.status === "DONE" || completed.has(e.taskId ?? 0)))
    )
      continue;
    items.push({
      ...e,
      project,
      start: e.day,
      end: e.day,
      followup: !!e.ruleId && followups.has(e.ruleId),
    });
  }
  const heading = month
    ? civil(first).toLocaleDateString(locale, {
        timeZone: "UTC",
        month: "long",
        year: "numeric",
      })
    : week
      ? shortDate(start, locale) + " – " + shortDate(dates[6]!, locale)
      : dueDate(date);
  function jump(d: string) {
    if (d) setPlanningDay(d);
  }
  function move(n: number) {
    jump(month ? shift(date, n) : plus(date, week ? 7 * n : n));
  }
  function select(d: string) {
    jump(d);
    if (!compact || mode === "timeline") change("calDay");
  }
  function add(d: string) {
    jump(d);
    capture("");
  }
  const save: SaveRange = (task, range) => {
    void call("plan_task", {
      taskId: task.id,
      expectedVersion: task.version,
      ...range,
    })
      .then(({ undoKey }) => {
        edit(undefined);
        if (
          range.planDate &&
          (range.planDate < start || range.planDate >= end || compact)
        )
          jump(range.planDate);
        toast.success(range.planDate ? t("saved") : t("calRemove"), {
          id: "cal-saved",
          action: undoKey
            ? {
                label: t("undo"),
                onClick: () => {
                  if (useUndo.getState().at(-1) === undoKey) void undo();
                  else toast.info(t("undoExpired"));
                },
              }
            : undefined,
        });
      })
      .catch(alreadyReported);
  };
  const { preview, start: drag, handlers } = useCalendarDrag(save);
  const drop = preview?.drop;
  const highlight = (d: string) =>
    !!drop?.planDate &&
    drop.planDate <= d &&
    (drop.planEnd || drop.planDate) >= d;
  const actions = {
    today,
    choose:
      pool.length && (compact || collapsed)
        ? () => (compact ? show(true) : rail(true))
        : undefined,
    drag,
    edit: (task: AgendaTask) => {
      show(false);
      edit(task);
    },
    add,
    select,
    highlight,
  };
  const board = { date, items, dates };
  const doneToggle = <ShowDone hide={hide} toggle={toggle} />;
  const poolProps = { items: pool, target: drop?.planDate === "", openMenu };
  return (
    <CalendarContext.Provider value={actions}>
      <div
        className="calPage"
        data-collapsed={collapsed}
        data-dragging={!!preview}
        {...handlers}
      >
        {!compact && !collapsed && (
          <CalendarPool {...poolProps} close={() => rail(false)} />
        )}
        {compact && (
          <Sheet open={drawer} onOpenChange={show}>
            <SheetContent
              side="left"
              aria-describedby={undefined}
              className="calDrawer"
            >
              <SheetTitle className="sr-only">{t("calPool")}</SheetTitle>
              <CalendarPool {...poolProps} drawer close={() => show(false)} />
            </SheetContent>
          </Sheet>
        )}
        <div className="calMain">
          <CalendarToolbar
            date={date}
            mode={mode}
            change={change}
            heading={heading}
            marks={dates.filter((d) =>
              items.some((x) => x.start <= d && x.end >= d),
            )}
            move={move}
            jump={jump}
            openMenu={openMenu}
            showPool={() => (compact ? show(true) : rail(true))}
            poolCount={pool.length}
          >
            <ProjectFilter
              projects={projects}
              selected={selected}
              filter={filter}
              hide={hide}
              toggle={toggle}
            />
          </CalendarToolbar>
          <div className="calScroll" key={mode + start}>
            {(page.failed || (page.loading && !items.length)) && (
              <PageStatus {...page} />
            )}
            {mode === "calWeek" && !compact && (
              <Week {...board} doneToggle={doneToggle} />
            )}
            {month && <Month {...board} compact={compact} />}
            {mode === "timeline" && <Timeline {...board} projects={visible} />}
            {(mode === "calDay" || (compact && mode !== "timeline")) && (
              <CalendarAgenda
                {...board}
                dates={month ? [] : calendarRange(date, "calWeek").dates}
              />
            )}
          </div>
        </div>
        {editing && (
          <ScheduleTask
            task={editing}
            project={data.projects.find((p) => p.id === editing.projectId)!}
            date={date}
            save={save}
            close={() => edit(undefined)}
          />
        )}
        {preview && (
          <div
            className="calGhost"
            style={{
              left: Math.min(window.innerWidth - 238, preview.x + 12),
              top: Math.min(window.innerHeight - 84, preview.y + 16),
            }}
          >
            <b>{preview.task.title}</b>
            {drop?.planDate
              ? shortDate(drop.planDate, locale) +
                (drop.planEnd ? " – " + shortDate(drop.planEnd, locale) : "")
              : drop
                ? t("calRemove")
                : t("calDrag")}
          </div>
        )}
      </div>
    </CalendarContext.Provider>
  );
}
