import { useBrowser } from "./useBrowser";
import { isProjectSnapshot } from "@/api/snapshot";
import { ProjectContext } from "@/state/project";
import { lazy, Suspense, useLayoutEffect, useState } from "react";
import { Toaster } from "sonner";
import { Button } from "@/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/ui/sheet";
import { useLauncher } from "@/state/launcher";
import { Header } from "./Header";
import { ProjectForm } from "@/features/projects/ProjectForm";
import { t, errorText, useLocale } from "@/locales/strings";
import { go } from "@/state/navigation";
import { useApp } from "@/state/store";
import { personalPages, Navigation } from "./Navigation";
import { Login } from "./Login";
import { Workspace } from "./Workspace";
import { Overview } from "@/features/projects/Overview";
import { useShortcuts } from "./useShortcuts";

const CommandMenu = lazy(() => import("@/features/commands/CommandMenu"));
const QuickAdd = lazy(() => import("@/features/commands/QuickAdd"));
const CalendarPage = lazy(() => import("@/features/planning/CalendarPage"));
const Weekly = lazy(() => import("@/features/reports/Weekly"));
const HealthPage = lazy(() => import("@/features/reports/HealthPage"));
const Daily = lazy(() => import("@/features/planning/Daily"));

export function App() {
  const data = useApp((s) => s.data);
  const projectId = useApp((s) => s.projectId);
  const view = useApp((s) => s.view);
  const prefs = useApp((s) => s.prefs);
  const auth = useApp((s) => s.auth);
  const error = useApp((s) => s.error);
  const daily = view === "today" || view === "waiting";
  const seed = useLauncher((s) => s.capture);
  const menu = useLauncher((s) => s.commands);
  useBrowser();
  useShortcuts();
  const lang = useLocale();
  const [show, create] = useState(false),
    [mobile, open] = useState(false),
    [hide, collapse] = useState(false);
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", prefs.dark);
    document.documentElement.lang = lang;
    document.title =
      (data?.board?.name ||
        t(personalPages.find(([key]) => key === view)?.[1] ?? "overview")) +
      " · QuestCounter";
  }, [prefs.dark, lang, data?.board?.name, view, daily]);
  const nav = (
    <Navigation create={() => create(true)} hide={() => open(false)} />
  );
  return (
    <>
      <Toaster
        containerAriaLabel={t("notifications")}
        theme={prefs.dark ? "dark" : "light"}
        position="bottom-center"
        richColors
      />
      {auth ? (
        <Login />
      ) : (
        <div className="app">
          {!hide && <aside>{nav}</aside>}
          <Sheet open={mobile} onOpenChange={open}>
            <SheetContent
              side="left"
              className="phoneNav"
              aria-describedby={undefined}
            >
              <SheetTitle className="sr-only">{t("menu")}</SheetTitle>
              {nav}
            </SheetContent>
          </Sheet>
          <main>
            <Header open={() => open(true)} collapse={() => collapse(!hide)} />
            {error ? (
              <div className="welcome">
                <p>{errorText(error)}</p>
                <Button variant="outline" onClick={() => go()}>
                  {t("overview")}
                </Button>
              </div>
            ) : !data ? (
              <div className="welcome">…</div>
            ) : !projectId ? (
              view === "calendar" ? (
                <Suspense fallback={null}>
                  <CalendarPage />
                </Suspense>
              ) : view === "weekly" ? (
                <Suspense fallback={null}>
                  <Weekly />
                </Suspense>
              ) : view === "health" ? (
                <Suspense fallback={null}>
                  <HealthPage />
                </Suspense>
              ) : daily ? (
                <Suspense fallback={<div className="welcome">…</div>}>
                  {data.agenda && (
                    <Daily key={view} waiting={view === "waiting"} />
                  )}
                </Suspense>
              ) : (
                data.agenda && (
                  <Overview
                    projects={data.projects}
                    create={() => create(true)}
                  />
                )
              )
            ) : (
              isProjectSnapshot(data, projectId) && (
                <ProjectContext value={data}>
                  <Workspace key={projectId} board={data.board} />
                </ProjectContext>
              )
            )}
          </main>
          {data && menu && (
            <Suspense fallback={null}>
              <CommandMenu create={() => create(true)} />
            </Suspense>
          )}
          {data && seed !== undefined && (
            <Suspense fallback={null}>
              <QuickAdd seed={seed} createProject={() => create(true)} />
            </Suspense>
          )}
          {show && <ProjectForm close={() => create(false)} />}
        </div>
      )}
    </>
  );
}
