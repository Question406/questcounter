import { ReportEditor, type ReportVersion } from "./ReportEditor";
import { PageStatus } from "@/shared/pages/PageStatus";
import { setReportScope } from "@/state/navigation";
import { useState } from "react";
import { CalendarRange, Folder, History, Pencil } from "lucide-react";
import { useApp } from "@/state/store";
import { Choice } from "@/ui/choice";
import { Button } from "@/ui/button";
import { Markdown } from "@/shared/markdown/markdown";
import { dueDate, t } from "@/locales/strings";
import { DataPage } from "@/shared/pages/DataPage";
import { usePageQuery } from "@/shared/pages/usePageQuery";
import { zoneQuery } from "@/lib/zoneQuery";
import {
  type Report,
  type Draft,
  WeeklyBody,
  markdown,
  ExportMenu,
} from "./ReportContent";
import "./weekly.css";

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
  const [editor, edit] = useState<ReportVersion>();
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
  const prior = usePageQuery<Draft>(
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
    <DataPage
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
    </DataPage>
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
  const page = usePageQuery<Draft>(
    "weekly?draft=" + id + (scope ? "&project=" + scope : ""),
  );
  const { value } = page;
  return (
    <>
      <PageStatus {...page} />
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
  const selected = useApp((s) => s.scope);
  const project = useApp((s) =>
    s.data!.projects.find((x) => x.id === selected && x.status === "ACTIVE"),
  );
  const scope = project?.id ?? 0;
  const historyPage = usePageQuery<Report>(
    "weekly?" + zoneQuery() + (scope ? "&project=" + scope : ""),
    true,
  );
  const { value } = historyPage;
  return (
    <>
      <PageStatus {...historyPage} />
      {value && (
        <Review
          key={scope}
          report={value}
          scope={scope}
          name={project?.name ?? t("healthAll")}
          choose={setReportScope}
        />
      )}
    </>
  );
}
