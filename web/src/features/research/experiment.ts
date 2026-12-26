import { localDate } from "@/lib/dates";

export const labels = {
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
export type FieldKey = keyof typeof labels;
export const keys = Object.keys(labels) as FieldKey[];
type Texts = Record<FieldKey, string>;
export type Experiment = Texts & {
  title: string;
  day: string;
  sourceTaskId: number | null;
  gpuHours: number | null;
  id: number;
  version: number;
  updatedAt: string;
  archived: number;
};
export function fields(r?: Experiment, copy = false) {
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
