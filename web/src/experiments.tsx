import { useDraft } from "@/shared/editing/drafts";
import { useState, useEffect, type ReactNode } from "react";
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
  SlidersHorizontal,
  ChartNoAxesColumn,
} from "lucide-react";
import { allTasks, type Board } from "@/state/model";
import { call } from "@/state/mutations";
import { go } from "@/state/navigation";
import { localDate } from "@/lib/dates";
import { Actions, Field, ignore, Modal } from "@/shared/editing/fields";
import { Merge, same, useCreate } from "@/shared/editing/editor";
import { Button } from "@/ui/button";
import { Choice } from "@/ui/choices";
import { Input } from "@/ui/input";
import { MarkdownInput, Markdown } from "@/shared/markdown/markdown";
import { DateField } from "@/ui/calendar";
import { DropdownMenuItem } from "@/ui/dropdown-menu";
import { t, dueDate, stamp, type MessageKey } from "@/locales/strings";
import {
  entryId,
  ListSearch,
  Options,
  ResearchPage,
  useResearch,
} from "./researchUI";
import "./experiments.css";

const labels = {
  hypothesis: "expQuestion",
  configuration: "expConfig",
  baseline: "expBaseline",
  metrics: "expMetrics",
  criteria: "expCriteria",
  results: "expResults",
  conclusion: "expConclusion",
  nextStep: "expNext",
  gpu: "expGpu",
  wandb: "expWandb",
} as const;
type FieldKey = keyof typeof labels;
const keys = Object.keys(labels) as FieldKey[];
type Texts = Record<FieldKey, string>;
type Experiment = Texts & {
  title: string;
  day: string;
  sourceTaskId: number | null;
  gpuHours: number | null;
  id: number;
  version: number;
  updatedAt: string;
  archived: number;
};
function fields(r?: Experiment, copy = false) {
  const texts = Object.fromEntries(keys.map((k) => [k, r?.[k] ?? ""])) as Texts;
  if (copy) {
    texts.results = texts.conclusion = texts.nextStep = texts.wandb = "";
  }
  return {
    ...texts,
    title: r?.title ?? "",
    day: copy || !r ? localDate().slice(0, 10) : r.day,
    sourceTaskId: r?.sourceTaskId ?? null,
    gpuHours: !copy && r?.gpuHours != null ? String(r.gpuHours) : "",
  };
}

function Section({
  icon,
  title,
  children,
  filled,
}: {
  icon: ReactNode;
  title: MessageKey;
  children: ReactNode;
  filled: boolean;
}) {
  return (
    <details className="expSection">
      <summary>
        {icon}
        {t(title)}
        <span className="grow" />
        {filled && <i />}
        <ChevronDown />
      </summary>
      <div>{children}</div>
    </details>
  );
}

function ExperimentEditor({
  board,
  initial,
  copy,
  latest,
  finish,
}: {
  board: Board;
  initial?: Experiment;
  copy?: Experiment;
  latest?: Experiment;
  finish: (id?: number) => void;
}) {
  const [base, setBase] = useState(initial);
  const [original] = useState(() => fields(initial ?? copy, !!copy));
  const [v, set] = useState(original);
  const create = useCreate();
  const conflict = base && latest && latest.version !== base.version;
  const close = () => finish();
  const tasks = allTasks(board);
  const showTask =
    v.sourceTaskId && !tasks.some((x) => x.id === v.sourceTaskId);
  const dirty = !same(v, base ? fields(base) : original);
  const cloud = useDraft(
    "experiment:" + board.id + ":" + (initial?.id ?? 0) + ":" + (copy?.id ?? 0),
    base ? fields(base) : original,
    v,
    set,
    base?.version,
  );
  const filled = (...list: FieldKey[]) => list.some((k) => !!v[k]);
  function field(k: FieldKey, short = false) {
    const props = {
      value: v[k],
      required: k === "hypothesis",
      maxLength: k === "hypothesis" ? 8000 : k === "wandb" ? 4096 : 16000,
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => set({ ...v, [k]: e.target.value }),
    };
    return (
      <Field key={k} label={labels[k]}>
        {short ? (
          <Input
            {...props}
            placeholder={k === "wandb" ? "https://wandb.ai/…" : undefined}
          />
        ) : (
          <MarkdownInput {...props} />
        )}
      </Field>
    );
  }
  function save() {
    const { title, sourceTaskId, gpuHours, ...experiment } = v;
    void (base ? call : create)("save_experiment", {
      projectId: board.id,
      title,
      experimentId: base?.id,
      expectedVersion: base?.version,
      sourceTaskId,
      experiment: {
        ...experiment,
        gpuHours: gpuHours === "" ? null : Number(gpuHours),
      },
    })
      .then((r) => {
        cloud.done();
        finish(r.id);
      })
      .catch(ignore);
  }
  return (
    <Modal
      icon={<FlaskConical />}
      title={t(base ? "expEdit" : "expNew")}
      close={close}
    >
      <form
        data-unsaved={dirty && !cloud.synced}
        className="labForm experimentForm"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        {cloud.banner}
        <Input
          autoFocus
          required
          aria-label={t("expTitle")}
          placeholder={t("expTitle")}
          value={v.title}
          maxLength={200}
          onChange={(e) => set({ ...v, title: e.target.value })}
        />
        {field("hypothesis")}
        <div className="properties">
          <DateField
            property
            required
            name="expDay"
            value={v.day}
            onChange={(day) => set({ ...v, day })}
          />
          <Choice
            property
            search="search"
            name="source"
            icon={<Link2 />}
            value={String(v.sourceTaskId ?? 0)}
            options={[
              { value: "0", label: t("noSource") },
              ...tasks.map((x) => ({
                value: String(x.id),
                label: "#" + x.id + " " + x.title,
              })),
              ...(showTask
                ? [
                    {
                      value: String(v.sourceTaskId),
                      label: "#" + v.sourceTaskId,
                    },
                  ]
                : []),
            ]}
            onChange={(s) => set({ ...v, sourceTaskId: Number(s) || null })}
          />
        </div>
        <div className="expSections">
          <Section
            icon={<SlidersHorizontal />}
            title="expSetup"
            filled={filled("baseline", "configuration", "metrics", "criteria")}
          >
            {field("configuration")}
            {field("baseline")}
            {field("metrics")}
            {field("criteria")}
          </Section>
          <Section
            icon={<ChartNoAxesColumn />}
            title="expFindings"
            filled={filled("results", "conclusion", "nextStep")}
          >
            {field("results")}
            {field("conclusion")}
            {field("nextStep")}
          </Section>
          <Section
            icon={<Cpu />}
            title="expCompute"
            filled={filled("gpu", "wandb") || !!v.gpuHours}
          >
            <div className="expGpuGrid">
              {field("gpu", true)}
              <Field label="expHours">
                <Input
                  type="number"
                  step="any"
                  min="0"
                  max="1000000000"
                  value={v.gpuHours}
                  onChange={(e) => set({ ...v, gpuHours: e.target.value })}
                />
              </Field>
            </div>
            {field("wandb", true)}
          </Section>
        </div>
        {conflict && base && latest && !latest.archived && (
          <Merge
            base={fields(base)}
            mine={v}
            latest={fields(latest)}
            labels={{
              ...labels,
              sourceTaskId: "source",
              title: "expTitle",
              day: "expDay",
              gpuHours: "expHours",
            }}
            apply={(value) => {
              setBase(latest);
              set(value);
            }}
          />
        )}
        {!!latest?.archived && <p role="alert">{t("conflict")}</p>}
        <Actions
          close={close}
          disabled={
            !v.title.trim() ||
            !v.hypothesis.trim() ||
            !v.day ||
            !!conflict ||
            (!!base && !dirty)
          }
        />
      </form>
    </Modal>
  );
}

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
  const { value, status } = useResearch<Experiment[]>(
    "projects/" + pid + "/experiments/" + id,
  );
  return (
    <div>
      {status}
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
  const { value, status } = useResearch<Experiment[]>(
    "projects/" + board.id + "/experiments",
  );
  const [editor, edit] = useState<{
    initial?: Experiment;
    copy?: Experiment;
  }>();
  const [expanded, expand] = useState(entryId);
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
    <ResearchPage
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
      {status}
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
                    go(board.id, r.sourceTaskId!, "experiments", false, 0, r.id)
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
    </ResearchPage>
  );
}
