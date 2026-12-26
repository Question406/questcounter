import { expect, test } from "@playwright/test";
import { fields, type Experiment } from "../src/features/research/experiment";

test("an experiment template keeps its setup and clears run-specific evidence", () => {
  const run: Experiment = {
    id: 5,
    version: 2,
    archived: 0,
    updatedAt: "2026-05-05T00:00:00Z",
    day: "2026-05-05",
    title: "Batch size",
    sourceTaskId: 3,
    hypothesis: "Throughput increases",
    configuration: "batch=16",
    baseline: "batch=8",
    metrics: "items/s",
    criteria: "gain > 5%",
    results: "+7%",
    conclusion: "supported",
    nextStep: "rerun",
    gpu: "A100",
    gpuHours: 3.5,
    wandb: "https://example.org/runs/5",
  };
  const original = fields(run);
  const copy = fields(run, true);
  expect(copy).toMatchObject({
    hypothesis: run.hypothesis,
    configuration: run.configuration,
    baseline: run.baseline,
    metrics: run.metrics,
    criteria: run.criteria,
    sourceTaskId: run.sourceTaskId,
    gpu: run.gpu,
    results: "",
    conclusion: "",
    nextStep: "",
    gpuHours: "",
    wandb: "",
  });
  expect(fields(run)).toEqual(original);
  expect(original.gpuHours).toBe("3.5");
});
