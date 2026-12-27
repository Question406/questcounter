import {
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  FlaskConical,
  NotebookPen,
  MessagesSquare,
} from "lucide-react";

import { dueDate, stamp, t } from "@/locales/strings";
import { copyText } from "@/shared/pages/copyText";
import { Options } from "@/shared/pages/DataPage";
import { DropdownMenuItem } from "@/ui/dropdown-menu";

import { openEvent, type EventItem } from "./events";

const sections = [
  ["completed", "reportCompleted", CheckCircle2],
  ["experiments", "reportRuns", FlaskConical],
  ["highlights", "reportNotes", NotebookPen],
  ["blockers", "reportBlocks", MessagesSquare],
  ["upcoming", "reportPlan", CalendarDays],
] as const;
type Fact = EventItem & {
  project: string;
  person?: string;
  subject?: string;
  followAt?: number;
  reason?: "planDate" | "due" | "reviewDate";
  commitRef?: string;
  wandb?: string;
};
export type Draft = {
  id: number;
  endDay: string;
  updatedAt: string;
  version: number;
  content: string;
};
export type Report = {
  start: string;
  end: string;
  through: string;
  groups: Record<(typeof sections)[number][0], Fact[]>;
  draft?: Draft;
  drafts: Omit<Draft, "content">[];
};
function details(r: Fact) {
  const reason =
    r.reason === "planDate" ? t("planOn") : r.reason ? t(r.reason) : "";
  return [
    reason,
    r.person,
    r.subject,
    r.results,
    r.conclusion,
    r.detail,
    r.gpuHours != null ? t("expHoursLabel", { n: r.gpuHours }) : "",
  ]
    .filter(Boolean)
    .join(" · ")
    .replace(/\s+/g, " ")
    .trim();
}
function itemTitle(r: Fact) {
  return (
    (["task", "milestone", "evidence"].includes(r.kind)
      ? "#" + r.id + " "
      : "") + r.title
  );
}
function period(r: Fact) {
  return r.followAt ? stamp(r.followAt) : r.day ? dueDate(r.day) : "";
}
export function markdown(report: Report, scope: string) {
  const lines = [
    "# " + t("reportView") + " · " + scope,
    report.start + " – " + report.end,
  ];
  for (const [key, label] of sections) {
    const rows = report.groups[key];
    lines.push(
      "",
      "## " +
        t(label) +
        (key === "upcoming"
          ? " · " + t("reportThrough", { day: report.through })
          : ""),
    );
    if (!rows.length) lines.push("- " + t("reportEmpty"));
    for (const r of rows)
      lines.push(
        "- " +
          [
            r.followAt ? stamp(r.followAt) : r.day,
            r.project,
            itemTitle(r),
            details(r),
            r.commitRef,
            r.wandb,
          ]
            .filter(Boolean)
            .join(" · ")
            .replace(/\s+/g, " "),
      );
  }
  return lines.join("\n");
}

export function WeeklyBody({ data }: { data: Report }) {
  return (
    <div className="weekRows">
      {sections.map(([key, label, Icon]) => (
        <section key={key}>
          <h2 className="labSection">
            <Icon />
            {t(label)}
            <span>{data.groups[key].length}</span>
            {key === "upcoming" && (
              <small>
                {t("reportThrough", { day: dueDate(data.through) })}
              </small>
            )}
          </h2>
          {data.groups[key].map((r, i) => (
            <button
              key={i}
              className="weekItem"
              disabled={!!r.cancelled}
              onClick={() => openEvent(r)}
            >
              <span className="labText">
                <strong>{itemTitle(r)}</strong>
                <small>
                  {r.project}
                  {details(r) && " · " + details(r)}
                </small>
              </span>
              <time>{period(r)}</time>
              <ChevronRight />
            </button>
          ))}
          {!data.groups[key].length && (
            <p className="labHint">{t("reportEmpty")}</p>
          )}
        </section>
      ))}
    </div>
  );
}

export function ExportMenu({ content, end }: { content: string; end: string }) {
  function saveFile() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([content], { type: "text/markdown;charset=utf-8" }),
    );
    a.download = "weekly-" + end + ".md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <Options>
      <DropdownMenuItem onSelect={() => void copyText(content)}>
        <Copy />
        {t("reportCopy")}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={saveFile}>
        <Download />
        {t("reportFile")}
      </DropdownMenuItem>
    </Options>
  );
}
