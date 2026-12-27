import {
  BookOpen,
  CheckCircle2,
  CircleDot,
  FlaskConical,
  Milestone,
  GitPullRequest,
} from "lucide-react";

import type { Status } from "@/domain/tasks";
import { go } from "@/state/navigation";

export const eventTypes = {
  milestone: ["lineMilestone", Milestone],
  task: ["lineTask", CircleDot],
  experiment: ["lineExp", FlaskConical],
  decision: ["DECISION", GitPullRequest],
  progress: ["progress", BookOpen],
  evidence: ["lineEvidence", CheckCircle2],
} as const;
export type EventItem = {
  kind: keyof typeof eventTypes;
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
    go({ projectId: item.projectId, view: "experiments", entryId: item.id });
  else if (item.kind === "progress" || item.kind === "decision")
    go({ projectId: item.projectId, view: "notes", entryId: item.id });
  else if (!item.cancelled)
    go({
      projectId: item.projectId,
      taskId: item.id,
      view: fromTimeline ? "timeline" : "board",
    });
}
