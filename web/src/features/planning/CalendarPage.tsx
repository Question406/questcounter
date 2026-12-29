import { useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
} from "lucide-react";

import { ProjectMark } from "@/features/projects/ProjectMark";
import { localDate, plus, shift } from "@/lib/dates";
import { zoneQuery } from "@/lib/zoneQuery";
import { useLocale, t, dueDate, weekdays } from "@/locales/strings";
import { DataPage, IconAction } from "@/shared/pages/DataPage";
import { PageStatus } from "@/shared/pages/PageStatus";
import { usePageQuery } from "@/shared/pages/usePageQuery";
import { setPlanningDay } from "@/state/navigation";
import { useApp, useActiveProjects } from "@/state/store";
import { DateMenu } from "@/ui/calendar";
import { Choice } from "@/ui/choice";
import { Picker } from "@/ui/property";

import { CalendarAgenda } from "./CalendarAgenda";
import {
  type CalendarEvent,
  kinds,
  eventTime,
  openEvent,
} from "./calendarEvents";
import { calendarRange, modes } from "./calendarRange";

import "./calendar.css";

export default function CalendarPage() {
  const locale = useLocale(),
    today = localDate().slice(0, 10);
  const day = useApp((s) => s.planDay) || today,
    projects = useActiveProjects();
  const [mode, change] = useState(
    () =>
      modes.find((x) => x === sessionStorage.getItem("calendar-view")) ||
      "calMonth",
  );
  const [project, filter] = useState(
    () => sessionStorage.getItem("calendar-project") || "",
  );
  const scope = projects.some((p) => String(p.id) === project) ? project : "";
  const { month, week, start, first, dates, end } = calendarRange(day, mode);
  const page = usePageQuery<CalendarEvent[]>(
    "calendar?start=" + start + "&end=" + end + "&" + zoneQuery(),
    true,
  );
  const { value } = page;
  const events = new Map<string, CalendarEvent[]>();
  for (const event of value ?? []) {
    if (scope && event.projectId !== +scope) continue;
    const group = events.get(event.day);
    if (group) group.push(event);
    else events.set(event.day, [event]);
  }
  const byId = new Map(projects.map((p) => [p.id, p]));
  const names = weekdays();
  const heading = month
    ? new Date(first + "T12:00Z").toLocaleDateString(locale, {
        timeZone: "UTC",
        month: "long",
        year: "numeric",
      })
    : week
      ? dueDate(start) + " – " + dueDate(plus(start, 6))
      : dueDate(day);
  const move = (n: number) =>
    setPlanningDay(month ? shift(day, n) : plus(day, week ? 7 * n : n));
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
                marks={Array.from(events.keys())}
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
                const rows = events.get(d) ?? [];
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
                        onClick={() => openEvent(e)}
                      >
                        <i />
                        <ProjectMark project={byId.get(e.projectId)} compact />
                        {eventTime(e, locale)}{" "}
                        <b className="truncate">{e.title}</b>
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
          {(week ? dates : [day]).map((date) => (
            <CalendarAgenda
              key={date}
              day={date}
              events={events.get(date) ?? []}
              projects={byId}
            />
          ))}
        </>
      )}
    </DataPage>
  );
}
