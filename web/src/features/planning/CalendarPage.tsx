import { PageStatus } from "@/shared/pages/PageStatus";
import { localDate, plus, shift } from "@/lib/dates";
import { useState } from "react";
import {
  CalendarDays,
  CalendarCheck2,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Bell,
  Flag,
  Clock3,
  Plus,
} from "lucide-react";
import { go, setPlanningDay } from "@/state/navigation";
import { useApp } from "@/state/store";
import { DataPage, IconAction } from "@/shared/pages/DataPage";
import { usePageQuery } from "@/shared/pages/usePageQuery";
import { zoneQuery } from "@/lib/zoneQuery";
import { useLocale, t, dueDate, weekdays } from "@/locales/strings";
import { Choice } from "@/ui/choice";
import { Picker } from "@/ui/property";
import { DateMenu } from "@/ui/calendar";
import { capture } from "@/state/launcher";
import "./calendar.css";

const modes = ["calDay", "calWeek", "calMonth"] as const;
const kinds = {
  planDate: ["planOn", CalendarCheck2],
  due: ["due", Flag],
  reviewDate: ["reviewDate", Clock3],
  reminder: ["calReminder", Bell],
} as const;
type Event = {
  projectId: number;
  taskId?: number;
  ruleId?: number;
  title: string;
  status?: string;
  at?: number;
  kind: keyof typeof kinds;
  day: string;
};
const monday = (date: string) =>
  plus(date, -((new Date(date + "T12:00Z").getUTCDay() + 6) % 7));
export default function CalendarPage() {
  const locale = useLocale(),
    today = localDate().slice(0, 10);
  const day = useApp((s) => s.planDay) || today,
    projects = useApp((s) => s.data!.projects).filter(
      (p) => p.status === "ACTIVE",
    );
  const [mode, change] = useState(
    () =>
      modes.find((x) => x === sessionStorage.getItem("calendar-view")) ||
      "calMonth",
  );
  const [project, filter] = useState(
    () => sessionStorage.getItem("calendar-project") || "",
  );
  const scope = projects.some((p) => String(p.id) === project) ? project : "";
  const month = mode === "calMonth",
    week = mode === "calWeek",
    first = day.slice(0, 8) + "01";
  const start = month ? monday(first) : week ? monday(day) : day;
  const days = month
    ? plus(start, 28) === shift(first, 1)
      ? 28
      : plus(start, 35) >= shift(first, 1)
        ? 35
        : 42
    : week
      ? 7
      : 1;
  const dates = Array.from({ length: days }, (_, i) => plus(start, i));
  const page = usePageQuery<Event[]>(
    "calendar?start=" + start + "&end=" + plus(start, days) + "&" + zoneQuery(),
    true,
  );
  const { value } = page;
  const list = (d: string) =>
    (value || []).filter(
      (e) => e.day === d && (!scope || e.projectId === +scope),
    );
  const names = weekdays();
  const heading = month
    ? new Date(first + "T12:00Z").toLocaleDateString(locale, {
        timeZone: "UTC",
        month: "long",
        year: "numeric",
      })
    : week
      ? dueDate(start) + " – " + dueDate(dates[6])
      : dueDate(day);
  const move = (n: number) =>
    setPlanningDay(month ? shift(day, n) : plus(day, week ? 7 * n : n));
  const time = (e: Event) =>
    e.at
      ? new Date(e.at * 1000).toLocaleTimeString(locale, {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
      : "";
  const open = (e: Event) =>
    e.taskId
      ? go({ projectId: e.projectId, taskId: e.taskId })
      : go({ projectId: e.projectId, view: "reminders", ruleId: e.ruleId });
  function agenda(d: string) {
    return (
      <section className="calAgenda" key={d}>
        <div>
          <h2>{dueDate(d)}</h2>
          <span className="grow" />
          <IconAction
            label="quickAdd"
            click={() => {
              setPlanningDay(d);
              capture("");
            }}
          >
            <Plus />
          </IconAction>
        </div>
        {!list(d).length && <p>{t("calEmpty")}</p>}
        {list(d).map((e, i) => {
          const [label, Icon] = kinds[e.kind];
          return (
            <button key={i} data-kind={e.kind} onClick={() => open(e)}>
              <span>
                <Icon />
                {time(e) || t(label)}
              </span>
              <strong className="truncate" data-status={e.status}>
                {e.title}
              </strong>
              <small className="truncate">
                {projects.find((p) => p.id === e.projectId)?.name}
              </small>
            </button>
          );
        })}
      </section>
    );
  }
  return (
    <DataPage
      global
      title="calendar"
      icon={<CalendarDays />}
      actions={
        <div className="calModes">
          {modes.map((m) => (
            <button
              key={m}
              aria-pressed={m === mode}
              onClick={() => {
                change(m);
                sessionStorage.setItem("calendar-view", m);
              }}
            >
              {t(m)}
            </button>
          ))}
        </div>
      }
    >
      <div className="calControls">
        <IconAction label="calPrev" click={() => move(-1)}>
          <ChevronLeft />
        </IconAction>
        <IconAction label="calNext" click={() => move(1)}>
          <ChevronRight />
        </IconAction>
        <h2>
          <Picker
            plain
            tall
            panel="datePanel"
            label="calJump"
            description={heading}
            focus=".pickerEntry input"
            trigger={
              <span className="calJump">
                {heading}
                <ChevronDown />
              </span>
            }
          >
            {(close) => (
              <DateMenu
                name="calJump"
                value={day}
                today={today}
                marks={Array.from(
                  new Set(
                    value
                      ?.filter((e) => !scope || e.projectId === +scope)
                      .map((e) => e.day),
                  ),
                )}
                required
                onChange={(d) => {
                  setPlanningDay(d);
                  close();
                }}
              />
            )}
          </Picker>
        </h2>
        <button
          type="button"
          className="calToday"
          onClick={() => setPlanningDay(today)}
        >
          {t("today")}
        </button>
        <span className="grow" />
        <Choice
          name="projects"
          compact
          labeled={false}
          options={[
            { value: "", label: t("calAll") },
            ...projects.map((p) => ({ value: String(p.id), label: p.name })),
          ]}
          value={scope}
          onChange={(s) => {
            filter(s);
            sessionStorage.setItem("calendar-project", s);
          }}
        />
      </div>
      <PageStatus {...page} />
      {value && (
        <>
          {month && (
            <div className="monthGrid">
              {dates.slice(0, 7).map((_, i) => (
                <span key={i}>{names[(i + 1) % 7]}</span>
              ))}
              {dates.map((d) => {
                const rows = list(d);
                return (
                  <div
                    className="calCell"
                    key={d}
                    data-other={d.slice(0, 7) !== day.slice(0, 7)}
                    data-selected={day === d}
                  >
                    <button
                      className="calNumber"
                      aria-label={dueDate(d)}
                      aria-current={d === today ? "date" : undefined}
                      aria-pressed={day === d}
                      onClick={() => setPlanningDay(d)}
                    >
                      <span>{+d.slice(-2)}</span>
                      <div className="calDots">
                        {Array.from(new Set(rows.map((e) => e.kind))).map(
                          (k) => (
                            <i key={k} data-kind={k} />
                          ),
                        )}
                      </div>
                    </button>
                    {rows.slice(0, 2).map((e, i) => (
                      <button
                        key={i}
                        className="calChip"
                        data-kind={e.kind}
                        data-status={e.status}
                        title={t(kinds[e.kind][0]) + " · " + e.title}
                        onClick={() => open(e)}
                      >
                        <i />
                        {time(e)} <b className="truncate">{e.title}</b>
                      </button>
                    ))}
                    {rows.length > 2 && (
                      <button
                        className="calMore"
                        onClick={() => {
                          setPlanningDay(d);
                          change("calDay");
                          sessionStorage.setItem("calendar-view", "calDay");
                        }}
                      >
                        {t("calMore", { count: rows.length - 2 })}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {week ? dates.map(agenda) : agenda(day)}
        </>
      )}
    </DataPage>
  );
}
