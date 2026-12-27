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

export type InboxItem = {
  ruleId: number;
  taskId?: number | null;
  id: number;
  title: string;
  projectId: number;
  due: number;
};
export type Delivery = Omit<InboxItem, "projectId"> & {
  target: string;
  status: "pending" | "sent" | "skipped" | "sending" | "cancelled";
  attempts: number;
  eventId: string;
  lastResult: string;
  retryAt: number | null;
};
