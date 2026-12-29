import { useState, useEffect, type ReactNode } from "react";
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MessagesSquare,
  Search,
  Sun,
  X,
} from "lucide-react";

import type { AgendaSnapshot } from "@/api/snapshot";
import type { AgendaTask, Followup } from "@/domain/tasks";
import { ProjectName } from "@/features/projects/ProjectMark";
import { localDate, plus } from "@/lib/dates";
import {
  t,
  dueDate,
  stamp,
  useLocale,
  type MessageKey,
} from "@/locales/strings";
import { go, setPlanningDay } from "@/state/navigation";
import { useApp } from "@/state/store";
import { Button } from "@/ui/button";

import { ActionIcon } from "./ActionIcon";
import { dailyAgenda } from "./agenda";
import { DayRow } from "./DayRow";
import { FollowActions } from "./Followups";

import "./taskPlan.css";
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
  byProject,
  rows,
  title,
  now,
}: {
  byProject: ReturnType<typeof dailyAgenda>["byProject"];
  rows: Followup[];
  title: MessageKey;
  now: number;
}) {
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
                <ProjectName project={byProject(f.projectId)} /> / #{f.taskId}{" "}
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

export default function Daily({
  data,
  waiting,
}: {
  data: AgendaSnapshot;
  waiting: boolean;
}) {
  const locale = useLocale();
  const [now, tick] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);
  const today = localDate(new Date(now)).slice(0, 10);
  const day = useApp((s) => s.planDay) || today;
  const [filter, setFilter] = useState("");
  const { byProject, planned, earlier, overdue, forecast, visible } =
    dailyAgenda(data, day, filter);
  const follow = data.followups || [];
  const due = follow.filter((f) => f.followAt <= now / 1000);
  const upcoming = follow.filter((f) => f.followAt > now / 1000);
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
            <FollowRows
              byProject={byProject}
              rows={due}
              title="followLate"
              now={now / 1000}
            />
            <FollowRows
              byProject={byProject}
              rows={upcoming}
              title="followNext"
              now={now / 1000}
            />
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
              byProject={byProject}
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
