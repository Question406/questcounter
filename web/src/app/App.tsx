import { lazy, Suspense, useLayoutEffect, useState } from "react";
import { Toaster } from "sonner";

import { ProjectForm } from "@/features/projects/ProjectForm";
import { t, useLocale } from "@/locales/strings";
import { useLauncher } from "@/state/launcher";
import { useApp } from "@/state/store";
import { Sheet, SheetContent, SheetTitle } from "@/ui/sheet";

import { Inbox } from "@/features/inbox/Inbox";
import { Appearance } from "./Appearance";
import { Header } from "./Header";
import { Login } from "./Login";
import { personalPages, Navigation } from "./Navigation";
import { Pages } from "./Pages";
import { useBrowser } from "./useBrowser";
import { useShortcuts } from "./useShortcuts";

const CarryNotice = lazy(() => import("@/features/planning/CarryNotice"));
const CommandMenu = lazy(() => import("@/features/commands/CommandMenu"));
const QuickAdd = lazy(() => import("@/features/commands/QuickAdd"));
export function App() {
  const data = useApp((s) => s.data);
  const view = useApp((s) => s.view);
  const prefs = useApp((s) => s.prefs);
  const auth = useApp((s) => s.auth);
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
  }, [prefs.dark, lang, data?.board?.name, view]);
  const calendar = view === "calendar";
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
          {!hide && !calendar && <aside>{nav}</aside>}
          <Sheet open={mobile} onOpenChange={open}>
            <SheetContent
              side="left"
              className="phoneNav"
              aria-describedby={undefined}
            >
              <SheetTitle className="sr-only">{t("menu")}</SheetTitle>
              {nav}
              {calendar && (
                <div className="row calendarPreferences">
                  <Inbox />
                  <Appearance />
                </div>
              )}
            </SheetContent>
          </Sheet>
          <main>
            {!calendar && (
              <Header
                open={() => open(true)}
                collapse={() => collapse(!hide)}
              />
            )}
            {data && (
              <Suspense fallback={null}>
                <CarryNotice data={data} />
              </Suspense>
            )}
            <Pages create={() => create(true)} openMenu={() => open(true)} />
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
