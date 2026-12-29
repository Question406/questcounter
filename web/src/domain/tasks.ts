export const statuses = ["TODO", "IN_PROGRESS", "BLOCKED", "DONE"] as const;

export type Status = (typeof statuses)[number];

export type Task = {
  id: number;
  projectId: number;
  title: string;
  description: string;
  assignee: string;
  due: string;
  category: string;
  status: Status;
  plannedOwner: string;
  planDate: string;
  planEnd?: string;
  dayPinned: number;
  dayOrder: number;
  itemCount: number;
  itemDone: number;
  blockedReason: string;
  version: number;
  sortOrder: number;
  waitingFor: number[];
  prerequisites: number[];
};

export type Log = {
  id: number;
  createdAt: string;
  note: string;
  fromStatus: Status | "";
  toStatus: Status;
};

export type CheckItem = { id: number; title: string; checked: number };

export type Followup = {
  taskId: number;
  projectId: number;
  title: string;
  version: number;
  person: string;
  subject: string;
  firstAt: string;
  followAt: number;
  timezone: string;
  ruleId: number;
};

export type Detail = {
  checklist: CheckItem[];
  followups: Followup[];
  id: number;
  sharedDetails?: boolean;
  history: Log[];
  evidence: {
    id: number;
    summary: string;
    commitRef: string;
    completedAt: string;
    changedFiles: string;
    stage: string;
    verificationResults: {
      name: string;
      result: "PASSED" | "FAILED" | "NOT_RUN";
      detail: string;
    }[];
  }[];
  blocks: {
    id: number;
    detail: string;
    reviewDate: string;
    reasonType: string;
    blockedAt: string;
    blocking: { blockingTaskId: number }[];
  }[];
  acceptance: { id: number; payload: string }[];
};

export type AgendaTask = Pick<
  Task,
  | "projectId"
  | "id"
  | "title"
  | "status"
  | "assignee"
  | "due"
  | "version"
  | "planDate"
  | "planEnd"
  | "dayPinned"
  | "dayOrder"
  | "itemCount"
  | "itemDone"
> & { reviewDate?: string; dependents: number; waitingFor?: number[] };
