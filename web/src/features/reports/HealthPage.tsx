import { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  History,
  Info,
  MessagesSquare,
  SlidersHorizontal,
} from "lucide-react";

import { localDate } from "@/lib/dates";
import { zoneQuery } from "@/lib/zoneQuery";
import { t, dueDate, stamp } from "@/locales/strings";
import { DataPage, ListSearch } from "@/shared/pages/DataPage";
import { PageStatus } from "@/shared/pages/PageStatus";
import { usePageQuery } from "@/shared/pages/usePageQuery";
import { go } from "@/state/navigation";
import { Button } from "@/ui/button";
import { Choice } from "@/ui/choice";

import "./health.css";

type Health = {
  projectId: number;
  name: string;
  last: string;
  stale: boolean;
  missing: boolean;
  deadlines: { id: number; title: string; due: string }[];
  waiting: {
    ruleId: number;
    id: number;
    title: string;
    person: string;
    subject: string;
    followAt: number;
  }[];
};
const signals = [
  "overdue",
  "healthWait",
  "healthDue",
  "healthStale",
  "healthMissing",
] as const;
function issues(p: Health, today: string) {
  const state = {
    overdue: p.deadlines.some((x) => x.due < today),
    healthDue: p.deadlines.some((x) => x.due >= today),
    healthWait: p.waiting.length > 0,
    healthStale: p.stale,
    healthMissing: p.missing,
  };
  return signals.filter((k) => state[k]);
}

function priority([first]: ReturnType<typeof issues>) {
  return first ? signals.indexOf(first) : signals.length;
}

export default function HealthPage() {
  const page = usePageQuery<Health[]>("project-health?" + zoneQuery(), true);
  const { value } = page;
  const [filter, choose] = useState("all");
  const [query, find] = useState("");
  const [expanded, expand] = useState(0);
  const today = localDate().slice(0, 10);
  const all = (value || []).map((p) => ({ ...p, flags: issues(p, today) }));
  const flagged = all.filter((p) => p.flags.length > 0).length;
  const shown = all
    .filter(
      (p) =>
        p.name.toLowerCase().includes(query.trim().toLowerCase()) &&
        (filter === "all" ||
          (filter === "issues" && p.flags.length) ||
          p.flags.some((f) => f === filter)),
    )
    .sort(
      (a, b) =>
        priority(a.flags) - priority(b.flags) ||
        b.flags.length - a.flags.length,
    );
  return (
    <DataPage
      title="healthView"
      icon={<Activity />}
      global
      actions={<ListSearch value={query} change={find} />}
    >
      <div className="labControls">
        <Choice
          name="healthFilter"
          value={filter}
          compact
          labeled={false}
          onChange={choose}
          icon={<SlidersHorizontal />}
          options={[
            { value: "all", label: t("healthAll") },
            { value: "issues", label: t("healthFlagged") },
            ...signals.map((k) => ({ value: k, label: t(k) })),
          ]}
        />
        <span className="grow" />
        {value && (
          <span className="labMeta">
            {t("healthSummary", { flagged, count: all.length })}
          </span>
        )}
      </div>
      <PageStatus {...page} />
      {shown.map((p) => (
        <article key={p.projectId} className="healthEntry">
          <button
            className="labRow healthProject"
            onClick={() => expand(p.projectId === expanded ? 0 : p.projectId)}
            aria-expanded={p.projectId === expanded}
          >
            <span
              className={"labTile " + (!p.flags.length ? "clear" : p.flags[0])}
            >
              {p.flags.length ? <CircleAlert /> : <CheckCircle2 />}
            </span>
            <span className="labText">
              <strong>{p.name}</strong>
              <small>
                {t("healthLast", {
                  day: p.last ? dueDate(p.last) : t("lineUndated"),
                })}
              </small>
            </span>
            <span className="healthFlags">
              {p.flags.length ? (
                p.flags.map((k) => (
                  <span key={k} className={"labPill " + k}>
                    {t(k)}
                  </span>
                ))
              ) : (
                <span className="labPill clear">{t("healthClear")}</span>
              )}
            </span>
            {expanded === p.projectId ? <ChevronDown /> : <ChevronRight />}
          </button>
          {expanded === p.projectId && (
            <div className="healthDetails">
              {p.deadlines.map((x) => (
                <button
                  key={x.id}
                  onClick={() => go({ projectId: p.projectId, taskId: x.id })}
                >
                  <CalendarDays />
                  <span>
                    #{x.id} {x.title}
                  </span>
                  <time>{dueDate(x.due)}</time>
                </button>
              ))}
              {p.waiting.map((x) => (
                <button
                  key={x.ruleId}
                  onClick={() => go({ projectId: p.projectId, taskId: x.id })}
                >
                  <MessagesSquare />
                  <span>
                    {x.person} · {x.subject}
                  </span>
                  <time>{stamp(x.followAt)}</time>
                </button>
              ))}
              {p.missing && <p className="labHint">{t("healthAction")}</p>}
              <div className="labInline">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => go({ projectId: p.projectId })}
                >
                  {t("board")}
                  <ArrowUpRight />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    go({ projectId: p.projectId, view: "timeline" })
                  }
                >
                  <History />
                  {t("timeline")}
                </Button>
              </div>
            </div>
          )}
        </article>
      ))}
      {value && !shown.length && <p className="labBlank">{t("labNoHits")}</p>}
      <details className="healthHelp">
        <summary>
          <Info />
          {t("healthRules")}
        </summary>
        <p>{t("healthExplain")}</p>
      </details>
    </DataPage>
  );
}
