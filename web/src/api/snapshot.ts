import type { Board } from "@/domain/board";
import type { Project, Note, Review } from "@/domain/projects";
import type { Channel, Delivery, Rule, InboxItem } from "@/domain/reminders";
import type { AgendaTask, Followup, Detail } from "@/domain/tasks";

type BaseSnapshot = {
  defaultAssignee?: string;
  projects: Project[];
  inbox: InboxItem[];
  seen: InboxItem[];
  paused: boolean;
};

// The global agenda and a project board are distinct server responses.
export type AgendaSnapshot = BaseSnapshot & {
  agenda: AgendaTask[];
  followups: Followup[];
  reviews: Review[];
  board?: never;
  detail?: never;
};

export type ProjectSnapshot = BaseSnapshot & {
  board: Board;
  notes: Note[];
  detail?: Detail;
  reminders: { rules: Rule[]; deliveries: Delivery[] };
  notifications: { channels: Channel[]; available: boolean };
  agenda?: never;
  followups?: never;
  reviews?: never;
};
export type Snapshot = AgendaSnapshot | ProjectSnapshot;

export function isProjectSnapshot(
  data: Snapshot,
  projectId: number,
): data is ProjectSnapshot {
  return data.board?.id === projectId;
}
