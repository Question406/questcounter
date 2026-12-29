import { lazy, Suspense } from "react";

import { isProjectSnapshot } from "@/api/snapshot";
import { Overview } from "@/features/projects/Overview";
import { t, errorText } from "@/locales/strings";
import { go } from "@/state/navigation";
import { ProjectContext } from "@/state/project";
import { useApp } from "@/state/store";
import { Button } from "@/ui/button";

import { Workspace } from "./Workspace";

const CalendarPage = lazy(() => import("@/features/planning/CalendarPage"));
const Weekly = lazy(() => import("@/features/reports/Weekly"));
const HealthPage = lazy(() => import("@/features/reports/HealthPage"));
const Daily = lazy(() => import("@/features/planning/Daily"));

export function Pages({
  create,
  openMenu,
}: {
  create: () => void;
  openMenu: () => void;
}) {
  const data = useApp((s) => s.data);
  const error = useApp((s) => s.error);
  const projectId = useApp((s) => s.projectId);
  const view = useApp((s) => s.view);
  if (error)
    return (
      <div className="welcome">
        <p>{errorText(error)}</p>
        <Button variant="outline" onClick={() => go()}>
          {t("overview")}
        </Button>
      </div>
    );
  if (!data) return <div className="welcome">…</div>;
  if (projectId) {
    if (!isProjectSnapshot(data, projectId)) return null;
    return (
      <ProjectContext value={data}>
        <Workspace key={projectId} />
      </ProjectContext>
    );
  }
  switch (view) {
    case "calendar":
      return (
        <Suspense fallback={null}>
          {data.agenda && <CalendarPage data={data} openMenu={openMenu} />}
        </Suspense>
      );
    case "weekly":
      return (
        <Suspense fallback={null}>
          <Weekly />
        </Suspense>
      );
    case "health":
      return (
        <Suspense fallback={null}>
          <HealthPage />
        </Suspense>
      );
    case "today":
    case "waiting":
      return (
        data.agenda && (
          <Suspense fallback={<div className="welcome">…</div>}>
            <Daily data={data} key={view} waiting={view === "waiting"} />
          </Suspense>
        )
      );
    default:
      return data.agenda && <Overview data={data} create={create} />;
  }
}
