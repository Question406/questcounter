import { useState, Fragment } from "react";
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  CircleDot,
  FlaskConical,
  History,
  Milestone,
  GitPullRequest,
  SlidersHorizontal,
  ArrowDownUp,
} from "lucide-react";
import { type Board, type Status } from "@/state/model";
import { go } from "@/state/navigation";
import { dueDate, historyNote, t, useLocale } from "@/locales/strings";
import { Choice } from "@/ui/choices";
import { ListSearch, ResearchPage, useResearch, zoneQuery } from "./researchUI";
import "./timeline.css";

const types = {
  milestone: ["lineMilestone", Milestone],
  task: ["lineTask", CircleDot],
  experiment: ["lineExp", FlaskConical],
  decision: ["DECISION", GitPullRequest],
  progress: ["progress", BookOpen],
  evidence: ["lineEvidence", CheckCircle2],
} as const;
export type EventItem = {
  kind: keyof typeof types;
  projectId: number;
  id: number;
  title: string;
  day: string;
  at?: string;
  detail?: string;
  results?: string;
  conclusion?: string;
  gpuHours?: number;
  hypothesis?: string;
  fromStatus?: Status;
  toStatus?: Status;
  stage?: string;
  cancelled?: number;
};
export function openEvent(item: EventItem, fromTimeline = false) {
  if (item.kind === "experiment")
    go(item.projectId, 0, "experiments", false, 0, item.id);
  else if (item.kind === "progress" || item.kind === "decision")
    go(item.projectId, 0, "notes", false, 0, item.id);
  else if (!item.cancelled)
    go(item.projectId, item.id, fromTimeline ? "timeline" : "board");
}
function description(item: EventItem) {
  if (item.kind === "experiment")
    return (
      [item.results, item.conclusion].filter(Boolean).join(" · ") ||
      item.hypothesis
    );
  const status =
    item.toStatus && item.fromStatus !== item.toStatus ? t(item.toStatus) : "";
  const text = item.detail || "";
  const label =
    item.kind === "task" || item.kind === "milestone"
      ? historyNote(text)
      : text;
  return [status, label].filter(Boolean).join(" · ");
}

export default function Timeline({ board }: { board: Board }) {
  const { status, value } = useResearch<EventItem[]>(
    "projects/" + board.id + "/timeline?" + zoneQuery(),
  );
  const [group, filter] = useState("all");
  const [query, find] = useState("");
  const [order, sort] = useState("desc");
  const locale = useLocale();
  const visible = value?.filter(
    (r) =>
      (group === "all" || r.kind === group) &&
      [r.title, description(r), r.day, r.hypothesis, "#" + r.id]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (order === "asc") visible?.reverse();
  return (
    <ResearchPage
      title="timeline"
      icon={<History />}
      actions={<ListSearch value={query} change={find} />}
    >
      <div className="labControls">
        <Choice
          name="lineType"
          icon={<SlidersHorizontal />}
          value={group}
          onChange={filter}
          compact
          labeled={false}
          options={[
            { value: "all", label: t("lineAll") },
            ...Object.entries(types).map(([k, [label, Icon]]) => ({
              value: k,
              label: t(label),
              icon: <Icon />,
            })),
          ]}
        />
        <Choice
          name="lineOrder"
          icon={<ArrowDownUp />}
          value={order}
          onChange={sort}
          compact
          labeled={false}
          options={[
            { value: "desc", label: t("lineNewest") },
            { value: "asc", label: t("lineOldest") },
          ]}
        />
      </div>
      {status}
      {visible?.length === 0 && (
        <p className="labBlank">
          {t(value?.length ? "labNoHits" : "lineEmpty")}
        </p>
      )}
      {visible?.map((r, i) => {
        const [label, Icon] = types[r.kind];
        const timed =
          !["experiment", "progress"].includes(r.kind) &&
          r.at &&
          Number.isFinite(Date.parse(r.at));
        return (
          <Fragment key={[r.kind, r.id, r.at, i].join("-")}>
            {(!i || visible[i - 1].day !== r.day) && (
              <h3 className="lineDay">
                {r.day ? dueDate(r.day) : t("lineUndated")}
              </h3>
            )}
            <button
              className={"lineEvent " + r.kind}
              disabled={!!r.cancelled}
              onClick={() => openEvent(r, true)}
            >
              <span className="lineIcon">
                <Icon />
              </span>
              <span className="labText">
                <span className="lineLabel">
                  <b>{t(label)}</b>
                  {timed && (
                    <time>
                      {new Date(r.at!).toLocaleTimeString(locale, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                  )}
                </span>
                <strong>{r.title}</strong>
                <small>{description(r)}</small>
              </span>
              {!r.cancelled && <ArrowUpRight />}
            </button>
          </Fragment>
        );
      })}
    </ResearchPage>
  );
}
