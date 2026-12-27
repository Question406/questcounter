import type { ProjectInfo } from "./projects";
import { statuses, type Task, type Status } from "./tasks";

export type Columns = Record<Status, Task[]>;

export type SavedView = {
  id: number;
  version: number;
  name: string;
  filter: string;
};

export type Board = ProjectInfo & {
  views: SavedView[];
  cancelled: Pick<Task, "id" | "title" | "version">[];
  defaults: string;
  defaultsVersion: number;
  columns: Columns;
  boardVersion: number;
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
