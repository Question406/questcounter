import type { Filters, Move } from "@/domain/board";
import type { Task } from "@/domain/tasks";

type Version = { taskId: number; expectedVersion: number };
type Fields = Pick<
  Task,
  "title" | "description" | "due" | "category" | "assignee"
>;
type Evidence = {
  summary: string;
  changedFiles: string;
  commitRef: string;
  verificationResults: { name: string; result: string; detail: string }[];
};
type Revision = { id: number; version: number };
export type PlanOrder = {
  planEnd?: string;
  beforeId?: number;
  afterId?: number;
  pinned?: boolean;
};
export type ChecklistEdit = {
  itemId?: number;
  checked?: boolean;
  title?: string;
  expectedVersion?: number;
};
export type MoveDetails = Partial<Evidence> & {
  assignee?: string;
  detail?: string;
  reviewDate?: string;
  reasonType?: string;
  blockingTaskIds?: number[];
  restoreRules?: boolean;
};

export type TaskCommands = {
  create_tasks: {
    projectId: number;
    tasks: (Fields & { dependsOnTaskIds: number[] })[];
  };
  quick_add: {
    projectId: number;
    title: string;
    planDate: string;
    planEnd?: string;
    due?: string;
    firstAt?: string;
    timezone?: string;
  };
  update_task_details: Version &
    Partial<Fields> & {
      projectId: number;
      restoreRules: boolean;
      prerequisiteTaskIds?: number[];
    };
  move_task: Omit<Move, "task"> &
    MoveDetails & { projectId: number; taskId: number; version: number };
  report_implementation: Version & Evidence;
  handoff_task: Version & { assignee: string; note: string };
  prioritize_task: Version;
  cancel_task: Version;
  restore_task: Version & { restoreRules: boolean };
  batch_tasks: {
    projectId: number;
    selection: (Revision & { alerts: Revision[]; claimToken?: string })[];
    plan?: string;
    due?: string;
    category?: string;
    firstAt: string;
    replaceAlerts: boolean;
    timezone: string;
  };
  save_view: {
    projectId: number;
    name: string;
    view: Filters;
    viewId?: number;
    expectedVersion?: number;
  };
  delete_view: { projectId: number; viewId: number; expectedVersion: number };
  move_plans: { plans: (Version & { planDate: string })[] };
  plan_task: Version & PlanOrder & { planDate: string };
  save_check_item: Version & ChecklistEdit;
  delete_check_item: Version & { itemId: number };
  save_followup: Version & {
    ruleId?: number;
    person: string;
    title: string;
    firstAt: string;
    timezone: string;
  };
  resolve_followup: Version & { ruleId: number };
};
