import type { Note, ProjectInfo } from "@/domain/projects";
import type { Spec, Targets } from "@/domain/reminders";
import type { Status } from "@/domain/tasks";

import type { TaskCommands } from "./taskCommands";

type ProjectFields = Pick<ProjectInfo, "name" | "description" | "icon" | "color"> & {
  projectId?: number;
  version?: number;
};
type Knowledge = Pick<
  Note,
  "title" | "kind" | "content" | "progressDate" | "reviewDate"
> & {
  projectId: number;
  sourceTaskId: number | null;
  supersedes?: number | null;
  knowledgeId?: number;
  expectedRevision?: number;
};
type ProjectCommands = {
  create_project: ProjectFields;
  update_project: ProjectFields;
  project_state: {
    projectId: number;
    version: number;
    status: ProjectInfo["status"];
  };
  submit_knowledge_draft: Knowledge;
  update_draft: Knowledge;
  review_knowledge: {
    projectId: number;
    knowledgeId: number;
    expectedRevision: number;
    status: "ACTIVE" | "DEPRECATED";
  };
  save_weekly: {
    projectId: number;
    progressDate: string;
    content: string;
    expectedVersion: number;
  };
  save_experiment: {
    projectId: number;
    title: string;
    experimentId?: number;
    expectedVersion?: number;
    sourceTaskId: number | null;
    experiment: { day: string; hypothesis: string; gpuHours: number | null };
  };
  archive_experiment: {
    projectId: number;
    experimentId: number;
    expectedVersion: number;
    archived: boolean;
  };
  save_resource: {
    projectId: number;
    resourceId?: number;
    expectedVersion?: number;
    name: string;
    kind: string;
    url: string;
    pinned: boolean;
  };
  delete_resource: {
    projectId: number;
    resourceId: number;
    expectedVersion: number;
  };
};

type ReminderCommands = {
  save_rule: {
    projectId: number;
    ruleId?: number;
    version?: number;
    taskVersion?: number;
    futureOnly: boolean;
    enabled: boolean;
    rule: Spec;
  };
  rule_state: {
    projectId: number;
    ruleId: number;
    version: number;
    enabled: boolean;
    archived: boolean;
  };
  save_channel: {
    channelId?: number;
    version?: number;
    name: string;
    url: string;
    enabled: boolean;
  };
  test_channel: { channelId: number; version: number };
  save_defaults: { projectId: number; version: number; rule: Targets };
  delivery_action: {
    projectId: number;
    deliveryId: number;
    attempts: number;
    status: "retry" | "cancel";
  };
  read_delivery: { projectId: number; deliveryId: number };
  read_all: { deliveryIds: number[] };
  snooze: { deliveryId: number; minutes: number };
};

type Inputs = TaskCommands &
  ProjectCommands &
  ReminderCommands & { undo: { undoKey: string } };
export type Command = keyof Inputs;
export type Params<K extends Command> = Inputs[K];

// Match the creation receipt rules in internal/tracker/creation.go.
// A save can either create a record or edit an existing version.
export function createsRecord(op: string, params: object) {
  switch (op) {
    case "create_project":
    case "create_tasks":
    case "quick_add":
    case "submit_knowledge_draft":
      return true;
    case "save_experiment":
      return !("experimentId" in params && params.experimentId);
    case "save_resource":
      return !("resourceId" in params && params.resourceId);
    case "save_rule":
      return !("ruleId" in params && params.ruleId);
    default:
      return false;
  }
}

// Responses expose the fields consumed by this client. Creation receipts
// intentionally contain fewer fields than the full records in a snapshot.
type Results = {
  create_tasks: { ids: number[] };
  create_project: { id: number };
  update_project: { id: number };
  quick_add: { id: number };
  save_experiment: { id: number };
  save_weekly: { id: number };
  test_channel: { ok: boolean; result: string };
};
export type Receipt = {
  undoKey?: string;
  taskId?: number;
  claimToken?: string;
  status?: Status;
};
export type Result<K extends Command> = Receipt &
  (K extends keyof Results ? Results[K] : unknown);
