import { useDraft } from "@/shared/editing/drafts";
import { useState } from "react";
import {
  CalendarRange,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  FlaskConical,
  Folder,
  History,
  NotebookPen,
  Pencil,
  MessagesSquare,
} from "lucide-react";
import { toast } from "sonner";
import { call } from "@/state/mutations";
import { useApp } from "@/state/store";
import { Choice } from "@/ui/choices";
import { Button } from "@/ui/button";
import { MarkdownInput, Markdown } from "@/shared/markdown/markdown";
import { DropdownMenuItem } from "@/ui/dropdown-menu";
import { Modal, Actions, ignore } from "@/shared/editing/fields";
import { dueDate, stamp, t } from "@/locales/strings";
import { Merge } from "@/shared/editing/editor";
import { openEvent, type EventItem } from "./timeline";
import {
  ResearchPage,
  Options,
  copyText,
  useResearch,
  zoneQuery,
} from "./researchUI";
import "./weekly.css";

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
type Draft = {
  id: number;
  endDay: string;
  updatedAt: string;
  version: number;
  content: string;
};
type Report = {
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
function markdown(report: Report, scope: string) {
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

function WeeklyBody({ data }: { data: Report }) {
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

function ExportMenu({ content, end }: { content: string; end: string }) {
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

type Version = {
  endDay: string;
  version: number;
  content: string;
  generated: boolean;
};
function ReportEditor({
  seed,
  scope,
  latest,
  close,
}: {
  seed: Version;
  scope: number;
  latest?: Draft;
  close: (saved?: number) => void;
}) {
  const [base, change] = useState(seed),
    [content, edit] = useState(seed.content);
  const conflict = (latest?.version ?? 0) !== base.version;
  const cloud = useDraft(
    "weekly:" + scope + ":" + seed.endDay,
    { content: base.content },
    { content },
    (v) => edit(v.content),
    base.version,
  );
  const save = () =>
    void call("save_weekly", {
      projectId: scope,
      progressDate: seed.endDay,
      content,
      expectedVersion: base.version,
    })
      .then((r) => {
        toast.success(t("saved"));
        cloud.done();
        close(r.id);
      })
      .catch(ignore);
  return (
    <Modal
      title={t("reportEditor")}
      icon={<NotebookPen />}
      close={() => close()}
    >
      <form
        data-unsaved={!cloud.synced && content !== seed.content}
        className="labForm weeklyEditor"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        {cloud.banner}
        <MarkdownInput
          autoFocus
          required
          aria-label={t("reportContent")}
          value={content}
          maxLength={160000}
          onChange={(e) => edit(e.target.value)}
        />
        {conflict && latest ? (
          <Merge
            base={{ content: base.content }}
            mine={{ content }}
            latest={{ content: latest.content }}
            labels={{ content: "reportContent" }}
            apply={(v) => {
              change({
                ...base,
                version: latest.version,
                content: latest.content,
              });
              edit(v.content);
            }}
          />
        ) : (
          <p className="labHint">
            {t(
              base.version && seed.generated
                ? "reportOverwrite"
                : "reportEvidence",
            )}
          </p>
        )}
        <Actions
          close={() => close()}
          disabled={
            conflict ||
            !content.trim() ||
            (!!latest && content.trim() === latest.content)
          }
          submit="draft"
        />
      </form>
    </Modal>
  );
}

function Review({
  report,
  name,
  scope,
  choose,
}: {
  report: Report;
  name: string;
  scope: number;
  choose: (id: number) => void;
}) {
  const [saved, select] = useState(0);
  const [editor, edit] = useState<Version>();
  const [generated, show] = useState(false);
  const projects = useApp((s) => s.data!.projects).filter(
    (p) => p.status === "ACTIVE",
  );
  const archive = report.drafts.find((d) => d.id === saved);
  const historical = archive && archive.endDay !== report.end;
  const activeDraft = historical ? undefined : report.draft;
  // Midnight may roll the live window forward while someone is typing.
  // Resolve a conflict against the editor's original day, never today's draft.
  const previous =
    editor && editor.endDay !== report.end
      ? report.drafts.find((x) => x.endDay === editor.endDay)
      : undefined;
  const prior = useResearch<Draft>(
    previous
      ? "weekly?draft=" + previous.id + (scope ? "&project=" + scope : "")
      : "",
  );
  const editorDraft =
    editor?.endDay === report.end ? report.draft : prior.value;
  const savedView = !!activeDraft && !generated;
  const body = savedView ? activeDraft.content : markdown(report, name);
  const controls = (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          edit({
            endDay: report.end,
            content: body,
            version: activeDraft?.version ?? 0,
            generated: !savedView,
          })
        }
      >
        <Pencil />
        {t("reportEdit")}
      </Button>
      <ExportMenu content={body} end={report.end} />
    </>
  );
  return (
    <ResearchPage
      global
      title="reportView"
      icon={<CalendarRange />}
      actions={!historical && controls}
    >
      <div className="labControls">
        <Choice
          compact
          labeled={false}
          name="reportProject"
          icon={<Folder />}
          value={String(scope)}
          onChange={(v) => choose(Number(v))}
          search="searchProject"
          options={[
            { value: "0", label: t("healthAll") },
            ...projects.map((p) => ({ value: String(p.id), label: p.name })),
          ]}
        />
        {!!report.drafts.length && (
          <Choice
            compact
            labeled={false}
            name="reportVersions"
            icon={<History />}
            value={String(historical ? saved : savedView ? activeDraft.id : 0)}
            options={[
              { value: "0", label: t("reportAuto") },
              ...report.drafts.map((d) => ({
                value: String(d.id),
                label: t("reportOlder", { day: dueDate(d.endDay) }),
              })),
            ]}
            onChange={(v) => {
              select(Number(v));
              show(!Number(v));
            }}
          />
        )}
      </div>
      {historical ? (
        <PriorDraft
          id={saved}
          scope={scope}
          back={() => {
            select(0);
            show(true);
          }}
        />
      ) : (
        <>
          <div className="weekHeading">
            <span>
              {dueDate(report.start)} – {dueDate(report.end)}
            </span>
            {savedView ? (
              <button className="link" onClick={() => show(true)}>
                {t("reportRefresh")}
              </button>
            ) : (
              <span className="labPill tinted">{t("reportAuto")}</span>
            )}
          </div>
          {savedView ? (
            <Markdown className="weeklyText" value={body} />
          ) : (
            <WeeklyBody data={report} />
          )}
        </>
      )}
      {editor && (
        <ReportEditor
          seed={editor}
          latest={editorDraft}
          scope={scope}
          close={(id) => {
            edit(undefined);
            if (id) {
              select(id);
              show(false);
            }
          }}
        />
      )}
    </ResearchPage>
  );
}

function PriorDraft({
  scope,
  id,
  back,
}: {
  scope: number;
  id: number;
  back: () => void;
}) {
  const { status, value } = useResearch<Draft>(
    "weekly?draft=" + id + (scope ? "&project=" + scope : ""),
  );
  return (
    <>
      {status}
      {value && (
        <>
          <div className="weekHeading">
            <span>{t("reportOlder", { day: dueDate(value.endDay) })}</span>
            <button className="link" onClick={back}>
              {t("reportRefresh")}
            </button>
            <ExportMenu content={value.content} end={value.endDay} />
          </div>
          <Markdown className="weeklyText" value={value.content} />
        </>
      )}
    </>
  );
}

export default function Weekly() {
  const [selected, select] = useState(() =>
    Number(new URLSearchParams(location.search).get("scope")),
  );
  const project = useApp((s) =>
    s.data!.projects.find((x) => x.id === selected && x.status === "ACTIVE"),
  );
  const scope = project?.id ?? 0;
  const { value, status } = useResearch<Report>(
    "weekly?" + zoneQuery() + (scope ? "&project=" + scope : ""),
  );
  function choose(id: number) {
    const url = new URL(location.href);
    if (id) url.searchParams.set("scope", String(id));
    else url.searchParams.delete("scope");
    history.replaceState(null, "", url);
    select(id);
  }
  return (
    <>
      {status}
      {value && (
        <Review
          key={scope}
          report={value}
          scope={scope}
          name={project?.name ?? t("healthAll")}
          choose={choose}
        />
      )}
    </>
  );
}
