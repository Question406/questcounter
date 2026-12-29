import type { Status } from "./tasks";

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

export type ProjectInfo = {
  icon?: string;
  color?: string;
  id: number;
  name: string;
  description: string;
  version: number;
  status: "ACTIVE" | "ARCHIVED";
};
export type Project = ProjectInfo & {
  counts: Record<Status, number>;
  total: number;
  latest?: Note;
};

export type Review = {
  projectId: number;
  title: string;
  reviewDate: string;
  id: number;
};
