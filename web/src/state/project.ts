import { createContext, useContext } from "react";

import type { ProjectSnapshot } from "@/api/snapshot";

// A workspace only mounts when the loaded project matches the current URL.
// Its children (including portalled dialogs) read that same snapshot.
export const ProjectContext = createContext<ProjectSnapshot | null>(null);

export function useProject() {
  const project = useContext(ProjectContext);
  if (!project) throw Error("useProject requires a project workspace");
  return project;
}
