import { useState, type ReactNode } from "react";
import {
  ChevronDown,
  Cpu,
  FlaskConical,
  Link2,
  SlidersHorizontal,
  ChartNoAxesColumn,
} from "lucide-react";

import { allTasks, type Board } from "@/domain/board";
import { t, type MessageKey } from "@/locales/strings";
import { same } from "@/shared/editing/changes";
import { DraftBanner } from "@/shared/editing/DraftBanner";
import { Actions, Field, Modal } from "@/shared/editing/fields";
import { Merge } from "@/shared/editing/Merge";
import { useDraft } from "@/shared/editing/useDraft";
import { MarkdownInput } from "@/shared/markdown/markdown";
import { alreadyReported } from "@/state/mutations";
import { useFormCommand } from "@/state/useFormCommand";
import { DateField } from "@/ui/calendar";
import { Choice } from "@/ui/choice";
import { Input } from "@/ui/input";

import { labels, fields, type FieldKey, type Experiment } from "./experiment";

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

export function ExperimentEditor({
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
  const submit = useFormCommand();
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
    void submit("save_experiment", {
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
      .catch(alreadyReported);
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
        <DraftBanner {...cloud} />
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
