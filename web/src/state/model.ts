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
export type Columns = Record<Status, Task[]>;
export type Note = {
  progressDate: string;
  reviewDate: string;
  supersedes: number | null;
  id: number;
  status: "ACTIVE" | "DRAFT" | "DEPRECATED";
  title: string;
  content: string;
  kind: "CONVENTION" | "DECISION" | "PITFALL" | "TROUBLESHOOTING";
  revision: number;
  sourceTaskId: number;
  sourceCommit: string;
  createdAt: string;
};
export type Project = {
  id: number;
  name: string;
  description: string;
  version: number;
  status: string;
  counts: Record<Status, number>;
  total: number;
  latest?: Note;
};
export type SavedView = {
  id: number;
  version: number;
  name: string;
  filter: string;
};
export type Board = Project & {
  views: SavedView[];
  cancelled: Pick<Task, "id" | "title" | "version">[];
  defaults: string;
  defaultsVersion: number;
  columns: Columns;
  boardVersion: number;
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
export type Channel = {
  id: number;
  name: string;
  host: string;
  enabled: number;
  allowed: boolean;
  version: number;
  uses: { name: string; title: string }[];
  defaults: { name: string }[];
};
export type Targets = { board: boolean; channelIds: number[] };
export type Spec = Targets & {
  align?: boolean;
  taskId?: number;
  beforeDays?: number;
  title: string;
  firstAt: string;
  frequency: "once" | "days" | "weekly";
  interval: number;
  localTime: string;
  timezone: string;
  weekdays: number[];
  webhooks?: string[];
};
export type Rule = {
  inboxOnly?: boolean;
  captureId?: number | null;
  captureClosed?: number | null;
  archived: number;
  suspended: number;
  id: number;
  spec: Spec;
  enabled: number;
  version: number;
  nextAt: number | null;
};
export type Delivery = {
  ruleId: number;
  taskId?: number | null;
  id: number;
  title: string;
  projectId: number;
  target: string;
  due: number;
  status: "pending" | "sent" | "skipped" | "sending" | "cancelled";
  attempts: number;
  eventId: string;
  lastResult: string;
  retryAt: number;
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
  | "dayPinned"
  | "dayOrder"
  | "itemCount"
  | "itemDone"
> & { reviewDate?: string; dependents: number };
export type Review = {
  projectId: number;
  title: string;
  reviewDate: string;
  id: number;
};
export type Snapshot = {
  defaultAssignee?: string;
  agenda?: AgendaTask[];
  followups?: Followup[];
  reviews?: Review[];
  projects: Project[];
  board?: Board;
  notes: Note[];
  detail?: Detail;
  reminders: { rules: Rule[]; deliveries: Delivery[] };
  inbox: Delivery[];
  seen: Delivery[];
  notifications: { channels: Channel[]; available: boolean };
  paused: boolean;
};
export type Move = {
  task: Task;
  status: Status;
  boardVersion: number;
  beforeId?: number;
  afterId?: number;
};
export type Filters = {
  sort?: string;
  body?: boolean;
  search: string;
  status: string;
  category: string;
  owner: string;
};

export const allTasks = (b: Board) => statuses.flatMap((s) => b.columns[s]);
