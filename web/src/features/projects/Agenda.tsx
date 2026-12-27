import { localDate, plus } from "@/lib/dates";
import { useState } from "react";
import {
  ChevronRight,
  CalendarDays,
  CalendarClock,
  AlarmClock,
  GitFork,
  CalendarOff,
  ListTodo,
  CalendarRange,
} from "lucide-react";
import type { AgendaSnapshot } from "@/api/snapshot";
import { go } from "@/state/navigation";
import { type Status, type AgendaTask } from "@/domain/tasks";
import { type Review } from "@/domain/projects";
import { t, dueDate } from "@/locales/strings";
import { Input } from "@/ui/input";

const groups = [
  "overdue",
  "nextWeek",
  "reviews",
  "blocking",
  "noDate",
  "allActive",
] as const;
export type Group = Status | (typeof groups)[number] | "active" | "";
const groupIcons = {
  overdue: AlarmClock,
  nextWeek: CalendarRange,
  reviews: CalendarClock,
  blocking: GitFork,
  noDate: CalendarOff,
  allActive: ListTodo,
};
export function Agenda({
  data,
  filter,
  choose,
}: {
  data: AgendaSnapshot;
  filter: Group;
  choose: (value: Group) => void;
}) {
  const { agenda = [], reviews = [], projects } = data;
  const [search, find] = useState("");
  const today = localDate().slice(0, 10),
    limit = plus(today, 7);
  const open = agenda.filter((row) => row.status !== "DONE");
  const buckets: Record<(typeof groups)[number], (AgendaTask | Review)[]> = {
    overdue: open.filter((i) => i.due && i.due < today),
    nextWeek: open.filter((i) => i.due >= today && i.due < limit),
    reviews: [...reviews, ...open.filter((i) => i.reviewDate)],
    blocking: open.filter((i) => i.dependents > 0),
    noDate: open.filter((i) => !i.due),
    allActive: open,
  };
  const rows = groups.includes(filter as (typeof groups)[number])
    ? buckets[filter as (typeof groups)[number]]
    : agenda.filter((row) => row.status === filter);
  const name = (id: number) => projects.find((p) => p.id === id)?.name || "";
  const when = (r: Review | AgendaTask) =>
    (filter === "reviews" ? r.reviewDate : "due" in r ? r.due : r.reviewDate) ||
    "";
  const shown = rows
    .filter((r) =>
      (
        name(r.projectId) +
        " " +
        r.title +
        " #" +
        r.id +
        ("assignee" in r ? " " + r.assignee : "")
      )
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => {
      if (
        filter === "blocking" &&
        "dependents" in a &&
        "dependents" in b &&
        a.dependents !== b.dependents
      )
        return b.dependents - a.dependents;
      return (when(a) || "z").localeCompare(when(b) || "z");
    });
  return (
    <section className="agenda">
      <div className="row wrap">
        <CalendarDays />
        <h2>{t("agenda")}</h2>
      </div>
      <div className="row wrap choicesBar">
        {groups.map((k) => {
          const Icon = groupIcons[k];
          return (
            <button
              key={k}
              aria-pressed={filter === k}
              onClick={() => {
                choose(filter === k ? "" : k);
                find("");
              }}
            >
              <Icon />
              {t(k)} <b>{buckets[k].length}</b>
            </button>
          );
        })}
      </div>
      {filter && filter !== "active" && (
        <div className="agendaList">
          <div className="row wrap">
            <b>{t(filter)}</b>
            <span className="grow" />
            <Input
              aria-label={t("taskLookup")}
              placeholder={t("taskLookup")}
              value={search}
              onChange={(e) => find(e.target.value)}
            />
            <button className="link" onClick={() => choose("")}>
              {t("hideQueue")}
            </button>
          </div>
          {!shown.length && <p className="muted">{t("noMatches")}</p>}
          {shown.map((item) => {
            const task = "status" in item;
            const date = when(item);
            return (
              <button
                className="agendaRow"
                key={(task ? "t" : "r") + item.id}
                onClick={() =>
                  task
                    ? go({ projectId: item.projectId, taskId: item.id })
                    : go({
                        projectId: item.projectId,
                        view: "notes",
                        entryId: item.id,
                      })
                }
              >
                <span
                  className={
                    date && date < today && (!task || item.status !== "DONE")
                      ? "BLOCKED"
                      : ""
                  }
                >
                  {date ? dueDate(date) : t("noDate")}
                </span>
                <div>
                  <b>
                    {task ? "#" + item.id + " · " : ""}
                    {item.title}
                  </b>
                  <small>
                    {name(item.projectId)} ·{" "}
                    {task
                      ? t(item.status) +
                        " · " +
                        (item.assignee || t("unassigned"))
                      : t("notes")}
                  </small>
                </div>
                {task && item.dependents > 0 ? (
                  <small>
                    {t("blocking")} · {item.dependents}
                  </small>
                ) : (
                  <span />
                )}
                <ChevronRight />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
