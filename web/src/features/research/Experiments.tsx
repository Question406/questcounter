import { PageStatus } from "@/shared/pages/PageStatus";
import { useApp } from "@/state/store";
import { useState, useEffect } from "react";
import {
  Archive,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Cpu,
  Copy,
  FlaskConical,
  History,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
} from "lucide-react";
import { allTasks, type Board } from "@/domain/board";
import { call } from "@/state/mutations";
import { go } from "@/state/navigation";
import { ignore } from "@/shared/editing/fields";
import { Button } from "@/ui/button";
import { Choice } from "@/ui/choice";
import { Markdown } from "@/shared/markdown/markdown";
import { DropdownMenuItem } from "@/ui/dropdown-menu";
import { t, dueDate, stamp } from "@/locales/strings";
import { ListSearch, Options, DataPage } from "@/shared/pages/DataPage";
import { usePageQuery } from "@/shared/pages/usePageQuery";
import { labels, keys, type Experiment } from "./experiment";
import { ExperimentEditor } from "./ExperimentEditor";
import "./experiments.css";

function Observation({ item: r }: { item: Experiment }) {
  return (
    <dl className="observation">
      {keys
        .filter((k) => r[k])
        .map((k) => (
          <div key={k}>
            <dt>{t(labels[k])}</dt>
            <dd>
              {k === "wandb" ? (
                <a
                  href={r.wandb}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link"
                >
                  {r.wandb}
                  <ArrowUpRight />
                </a>
              ) : (
                <Markdown value={r[k]} />
              )}
            </dd>
          </div>
        ))}
      {r.gpuHours != null && (
        <div>
          <dt>{t("expHours")}</dt>
          <dd>{r.gpuHours}</dd>
        </div>
      )}
    </dl>
  );
}

function Revisions({ pid, id }: { pid: number; id: number }) {
  const page = usePageQuery<Experiment[]>(
    "projects/" + pid + "/experiments/" + id,
  );
  const { value } = page;
  return (
    <div>
      <PageStatus {...page} />
      {value?.slice(1).map((r) => (
        <details className="expSection" key={r.version}>
          <summary>
            <History />
            {t("expVersion", { version: r.version })} · {stamp(r.updatedAt)}
            <ChevronDown />
          </summary>
          <b>{r.title}</b> · {dueDate(r.day)}
          {r.sourceTaskId && " · #" + r.sourceTaskId}
          <Observation item={r} />
        </details>
      ))}
      {value?.length === 1 && <p className="labHint">{t("none")}</p>}
    </div>
  );
}

export default function Experiments({ board }: { board: Board }) {
  const historyPage = usePageQuery<Experiment[]>(
    "projects/" + board.id + "/experiments",
  );
  const { value } = historyPage;
  const [editor, edit] = useState<{
    initial?: Experiment;
    copy?: Experiment;
  }>();
  const focus = useApp((s) => s.entryId);
  const [expanded, expand] = useState(focus);
  const [history, versions] = useState(false);
  const [query, find] = useState("");
  const [filter, choose] = useState("live");
  const active = board.status === "ACTIVE";
  const tasks = allTasks(board);
  const list = value?.filter(
    (r) =>
      !!r.archived === (filter === "archived") &&
      (filter === "live" ||
        filter === "archived" ||
        (filter === "recorded") === !!(r.conclusion || r.results)) &&
      [r.title, ...keys.map((k) => r[k])]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  useEffect(() => {
    if (expanded && list?.some((r) => r.id === expanded))
      document
        .getElementById("exp-" + expanded)
        ?.scrollIntoView({ block: "nearest" });
  }, [expanded, list?.length]);
  function toggle(id: number) {
    versions(false);
    expand(id === expanded ? 0 : id);
  }
  function finish(id?: number) {
    edit(undefined);
    if (id) {
      choose("live");
      find("");
      versions(false);
      expand(id);
    }
  }
  function archive(r: Experiment) {
    void call("archive_experiment", {
      projectId: board.id,
      experimentId: r.id,
      expectedVersion: r.version,
      archived: !r.archived,
    })
      .then(() => expand(0))
      .catch(ignore);
  }
  const hours = list?.reduce((s, r) => s + (r.gpuHours ?? 0), 0);
  return (
    <DataPage
      title="experiments"
      icon={<FlaskConical />}
      actions={
        <>
          <ListSearch value={query} change={find} />
          {active && (
            <Button size="sm" onClick={() => edit({})}>
              <Plus />
              {t("expNew")}
            </Button>
          )}
        </>
      }
    >
      <div className="labControls">
        <Choice
          name="expFilter"
          compact
          labeled={false}
          value={filter}
          onChange={choose}
          options={[
            { value: "live", label: t("expActive") },
            { value: "planned", label: t("expPlan") },
            { value: "recorded", label: t("expObserved") },
            { value: "archived", label: t("ARCHIVED") },
          ]}
        />
        <span className="grow" />
        {!!hours && (
          <span className="labPill">
            <Cpu />
            {t("expHoursLabel", { n: Number(hours.toFixed(3)) })}
          </span>
        )}
      </div>
      <PageStatus {...historyPage} />
      {list?.map((r) => (
        <div key={r.id} id={"exp-" + r.id} className="expRow">
          <div className="labRow">
            <button
              className="labMain"
              aria-expanded={r.id === expanded}
              onClick={() => toggle(r.id)}
            >
              <span className="labTile">
                {r.id === expanded ? <ChevronDown /> : <ChevronRight />}
              </span>
              <span className="labText">
                <strong>{r.title}</strong>
                <small>
                  {dueDate(r.day)} · {r.conclusion || r.results || r.hypothesis}
                </small>
              </span>
              <span
                className={
                  "labPill" + (r.results || r.conclusion ? " tinted" : "")
                }
              >
                {t(
                  r.archived
                    ? "ARCHIVED"
                    : r.results || r.conclusion
                      ? "expObserved"
                      : "expPlan",
                )}
              </span>
            </button>
            {active && (
              <Options>
                {!r.archived && (
                  <DropdownMenuItem onSelect={() => edit({ initial: r })}>
                    <Pencil />
                    {t("expEdit")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => edit({ copy: r })}>
                  <Copy />
                  {t("expCopy")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => archive(r)}>
                  {r.archived ? <RotateCcw /> : <Archive />}
                  {t(r.archived ? "restore" : "expArchive")}
                </DropdownMenuItem>
              </Options>
            )}
          </div>
          {expanded === r.id && (
            <div className="expBody">
              {r.sourceTaskId && tasks.some((x) => x.id === r.sourceTaskId) && (
                <button
                  className="link labInline"
                  onClick={() =>
                    go({
                      projectId: board.id,
                      taskId: r.sourceTaskId!,
                      view: "experiments",
                      entryId: r.id,
                    })
                  }
                >
                  <Link2 />#{r.sourceTaskId}{" "}
                  {tasks.find((x) => x.id === r.sourceTaskId)?.title}
                </button>
              )}
              <Observation item={r} />
              <div className="labInline">
                {active && !r.archived && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => edit({ initial: r })}
                  >
                    <Pencil />
                    {t("expEdit")}
                  </Button>
                )}
                {r.version > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-expanded={history}
                    onClick={() => versions(!history)}
                  >
                    <History />
                    {t("expPrevious")}
                  </Button>
                )}
              </div>
              {history && <Revisions pid={board.id} id={r.id} />}
            </div>
          )}
        </div>
      ))}
      {list?.length === 0 && (
        <p className="labBlank">
          {t(value?.length ? "labNoHits" : "expEmpty")}
        </p>
      )}
      {editor && (
        <ExperimentEditor
          {...editor}
          board={board}
          latest={value?.find((x) => x.id === editor.initial?.id)}
          finish={finish}
        />
      )}
    </DataPage>
  );
}
