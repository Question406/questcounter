import type { Destination } from "@/state/routes";

export type Hit = {
  kind:
    | "project"
    | "task"
    | "note"
    | "rule"
    | "history"
    | "experiment"
    | "resource";
  projectId: number;
  id: number;
  title: string;
  context: string;
};

export function searchTarget({ projectId, kind, id }: Hit): Destination {
  switch (kind) {
    case "project":
      return { projectId };
    case "task":
    case "history":
      return { projectId, taskId: id };
    case "rule":
      return { projectId, view: "reminders", ruleId: id };
    case "note":
      return { projectId, view: "notes", entryId: id };
    case "experiment":
      return { projectId, view: "experiments", entryId: id };
    case "resource":
      return { projectId, view: "resources", entryId: id };
  }
}
