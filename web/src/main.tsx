import { statusIcons } from "@/ui/statusIcons";
import { DesktopSettings } from "./desktop";
import { undo, useUndo } from "@/state/mutations";
import { Undo2 } from "lucide-react";
import { type Group } from "./agenda";
import { checkClaim } from "@/features/tasks/claims";
import { Links } from "@/shared/editing/editor";
import { Markdown } from "@/shared/markdown/markdown";
import { lazy, Suspense, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { toast, Toaster } from "sonner";
import {
  History,
  ChevronDown,
  CalendarRange,
  Activity,
  Library,
  CalendarCheck2,
  MessagesSquare,
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  Columns3,
  Folder,
  Globe2,
  LayoutGrid,
  Menu,
  Moon,
  Pencil,
  Plus,
  Search,
  Sun,
  PanelLeft,
  FlaskConical,
  Braces,
  FileText,
} from "lucide-react";
import { Button } from "@/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/ui/dropdown-menu";
import { Input } from "@/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/ui/sheet";
import { capture, commands, useLauncher } from "@/state/launcher";
const CommandMenu = lazy(() => import("@/features/commands/CommandMenu"));
const QuickAdd = lazy(() => import("@/features/commands/QuickAdd"));
const CalendarPage = lazy(() => import("@/features/planning/CalendarPage"));
const Weekly = lazy(() => import("@/features/reports/Weekly"));
const HealthPage = lazy(() => import("@/features/reports/HealthPage"));
const personalPages = [
  ["today", "dayPlan", CalendarCheck2],
  ["waiting", "waitingList", MessagesSquare],
  ["calendar", "calendar", CalendarRange],
  ["health", "healthView", Activity],
  ["weekly", "reportView", CalendarRange],
] as const;
const Timeline = lazy(() => import("@/features/reports/Timeline"));
const Experiments = lazy(() => import("@/features/research/Experiments"));
const Resources = lazy(() => import("@/features/research/Resources"));
const Daily = lazy(() => import("@/features/planning/Daily"));
const Agenda = lazy(() =>
  import("./agenda").then((m) => ({ default: m.Agenda })),
);
const QuestBoard = lazy(() =>
  import("@/features/board/QuestBoard").then((m) => ({ default: m.QuestBoard })),
);
const Notes = lazy(() =>
  import("@/features/projects/Notes").then((m) => ({ default: m.Notes })),
);
const Reminders = lazy(() =>
  import("@/features/reminders/Reminders").then((m) => ({ default: m.Reminders })),
);
import { QuestDetail } from "@/features/tasks/QuestDetail";
import { TaskForm } from "@/features/tasks/TaskForm";
import { ProjectForm } from "@/features/projects/ProjectForm";
import { MoveForm, transitions, moveTask } from "@/features/tasks/MoveForm";
import { ignore } from "@/shared/editing/fields";
import {
  t,
  catalogs,
  errorText,
  language,
  locales,
  stamp,
  useLocale,
} from "@/locales/strings";
import {
  type Board,
  type Move,
  type Project,
  allTasks,
  statuses,
} from "@/state/model";
import { go } from "@/state/navigation";
import { useApp, prefer } from "@/state/store";
import { connect } from "@/state/connection";
import { call } from "@/state/mutations";
import { AboutQuestCounter, Wordmark, QuestMark } from "@/ui/brand";
import "./style.css";
import "./pickers.css";

function Mark({ id }: { id: number }) {
  const Icon = [Folder, FileText, FlaskConical, Braces][id % 4];
  return (
    <span className={"mark c" + (id % 6)}>
      <Icon />
    </span>
  );
}
function Navigation({
  create,
  hide,
}: {
  create: () => void;
  hide: () => void;
}) {
  const { data, pid, view, pending, online } = useApp();
  const canUndo = useUndo((s) => s.length > 0);
  function open(id = 0) {
    go(id);
    hide();
  }
  return (
    <nav aria-label={t("menu")}>
      <AboutQuestCounter />
      {personalPages.map(([key, label, Icon]) => (
        <button
          key={key}
          className="navlink"
          aria-current={!pid && view === key ? "page" : undefined}
          onClick={() => {
            go(0, 0, key);
            hide();
          }}
        >
          <Icon />
          {t(label)}
        </button>
      ))}
      <button
        className="navlink"
        aria-current={!pid && view === "board" ? "page" : undefined}
        onClick={() => open()}
      >
        <LayoutGrid />
        {t("overview")}
      </button>
      <div className="navTitle row">
        {t("projects")}
        <span className="grow" />
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t("newProject")}
          onClick={() => {
            hide();
            create();
          }}
        >
          <Plus />
        </Button>
      </div>
      <div className="navList">
        {data?.projects
          .filter((p) => p.status === "ACTIVE" || p.id === pid)
          .map((p) => (
            <button
              className="navlink"
              aria-current={pid === p.id ? "page" : undefined}
              key={p.id}
              onClick={() => open(p.id)}
            >
              <Mark id={p.id} />
              <span className="truncate">{p.name}</span>
            </button>
          ))}
      </div>
      <div className="guild-scene" aria-hidden="true" />
      <div className="connection row">
        <span className={online ? "on" : ""} />
        {t(pending ? "saving" : online ? "synced" : "connecting")}
        {canUndo && (
          <button
            type="button"
            className="undoAction"
            aria-label={t("undo")}
            title={t("undo") + " · ⌘Z / Ctrl+Z"}
            disabled={pending}
            onClick={() => {
              hide();
              void undo();
            }}
          >
            <Undo2 />
            {t("undo")}
          </button>
        )}
      </div>
    </nav>
  );
}
function Appearance() {
  const lang = useLocale();
  const dark = useApp((s) => s.prefs.dark);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            className="language-trigger"
            variant="ghost"
            size="sm"
            aria-label={t("language")}
            title={t("language")}
          >
            <Globe2 />
            <span lang={lang}>{t("selfName")}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="language-menu">
          {locales.map((locale) => (
            <DropdownMenuItem
              key={locale}
              lang={locale}
              onSelect={() => language(locale)}
            >
              {catalogs[locale].selfName}
              <span className="grow" />
              {locale === lang && <Check />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <div className="theme-switch" role="group" aria-label={t("theme")}>
        {(
          [
            ["light", Sun],
            ["dark", Moon],
          ] as const
        ).map(([mode, Icon]) => (
          <button
            key={mode}
            type="button"
            title={t(mode)}
            aria-label={t(mode)}
            aria-pressed={dark === (mode === "dark")}
            onClick={() => prefer({ dark: mode === "dark" })}
          >
            <Icon />
          </button>
        ))}
      </div>
    </>
  );
}

function Header({
  open,
  collapse,
}: {
  open: () => void;
  collapse: () => void;
}) {
  const { data, pid } = useApp();
  const [inbox, setInbox] = useState(false),
    [history, showHistory] = useState(false);
  const p = data?.projects.find((p) => p.id === pid);
  return (
    <header className="row">
      <Button
        variant="ghost"
        size="icon-sm"
        className="mobile"
        aria-label={t("menu")}
        onClick={open}
      >
        <Menu />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        className="desktop"
        aria-label={t("menu")}
        onClick={collapse}
      >
        <PanelLeft />
      </Button>
      <button
        className="compact-brand"
        aria-label={t("overview")}
        onClick={() => go()}
      >
        <Wordmark />
      </button>
      {p ? (
        <>
          <button className="crumb" onClick={() => go()}>
            {t("overview")}
          </button>
          <ChevronRight className="muted" />
          <span className="truncate">{p.name}</span>
        </>
      ) : (
        <span className="workspace-name">{t("unnamed")}</span>
      )}
      <span className="grow" />
      {data?.paused && <small>{t("paused")}</small>}
      <div className="row controls">
        <button
          title={t("commands")}
          aria-label={t("commands")}
          className="cmdTrigger"
          onClick={() => commands(true)}
        >
          <Search />
          <span>{t("cmdSearch")}</span>
          <kbd>
            {/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl "}K
          </kbd>
        </button>
        <Button
          className="quickTrigger"
          aria-label={t("quickAdd")}
          title={t("quickAdd")}
          size="sm"
          variant="ghost"
          onClick={() => capture("")}
        >
          <Plus />
          <span>{t("quickAdd")}</span>
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="relative"
          aria-label={t("inbox")}
          onClick={() => {
            showHistory(false);
            setInbox(true);
          }}
        >
          <Bell />
          {!!data?.inbox.length && <span className="dot" />}
        </Button>
        <Appearance />
      </div>
      <Sheet open={inbox} onOpenChange={setInbox}>
        <SheetContent aria-describedby={undefined} className="details">
          <SheetTitle>{t("inbox")}</SheetTitle>
          <DesktopSettings />
          <div className="row wrap">
            <Button
              size="sm"
              variant={history ? "outline" : "default"}
              onClick={() => showHistory(false)}
            >
              {t("unread")} · {data?.inbox.length}
            </Button>
            <Button
              size="sm"
              variant={!history ? "outline" : "default"}
              onClick={() => showHistory(true)}
            >
              {t("readHistory")}
            </Button>
            {!history && !!data?.inbox.length && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  void call("read_all", {
                    deliveryIds: data.inbox.map((i) => i.id),
                  }).catch(ignore)
                }
              >
                {t("readAll")}
              </Button>
            )}
          </div>
          {!data?.[history ? "seen" : "inbox"]?.length && (
            <p className="muted">{t("none")}</p>
          )}
          {data?.[history ? "seen" : "inbox"].map((d) => (
            <div className="record" key={d.id}>
              <small>
                {stamp(d.due)} ·{" "}
                {data.projects.find((p) => p.id === d.projectId)?.name}
              </small>
              <h3>{d.title}</h3>
              <div className="row wrap">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setInbox(false);
                    go(
                      d.projectId,
                      d.taskId || 0,
                      d.taskId ? "board" : "reminders",
                      false,
                      d.taskId ? 0 : d.ruleId,
                    );
                  }}
                >
                  {t(d.taskId ? "viewTask" : "reminders")}
                  <ArrowRight />
                </Button>
                {!history && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void call("snooze", {
                          deliveryId: d.id,
                          minutes: 15,
                        }).catch(ignore)
                      }
                    >
                      {t("snooze")}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() =>
                        void call("read_delivery", {
                          projectId: d.projectId,
                          deliveryId: d.id,
                        }).catch(ignore)
                      }
                    >
                      {t("read")}
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </SheetContent>
      </Sheet>
    </header>
  );
}
function Progress({ p }: { p: Project }) {
  return (
    <div>
      <div className="bar" aria-hidden="true">
        {(["DONE", "IN_PROGRESS", "BLOCKED"] as const).map(
          (s) =>
            p.counts[s] > 0 && (
              <span
                key={s}
                className={s}
                style={{
                  width: ((p.counts[s] || 0) * 100) / (p.total || 1) + "%",
                }}
              />
            ),
        )}
      </div>
      <small>
        {p.counts.DONE || 0} / {p.total}
      </small>
    </div>
  );
}
function Overview({
  projects,
  create,
}: {
  projects: Project[];
  create: () => void;
}) {
  const [search, setSearch] = useState("");
  const [group, choose] = useState<Group>("");
  const active = projects.filter((p) => p.status === "ACTIVE");
  const filtered = (group === "active" ? active : projects).filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div className="overview">
      <div className="row">
        <h1>{t("overview")}</h1>
        <span className="grow" />
        {projects.length > 0 && (
          <Button size="sm" onClick={create}>
            <Plus />
            {t("newProject")}
          </Button>
        )}
      </div>
      {!projects.length ? (
        <div className="welcome">
          <QuestMark size={132} />
          <h2>{t("empty")}</h2>
          <p className="muted">{t("intro")}</p>
          <Button onClick={create}>
            <Plus />
            {t("newProject")}
          </Button>
        </div>
      ) : (
        <>
          <div className="metrics">
            {(["active", ...statuses] as const).map((s) => {
              const Icon =
                s === "active" ? Folder : statusIcons[s as keyof typeof statusIcons];
              return (
                <button
                  key={s}
                  className="metric"
                  aria-pressed={group === s}
                  onClick={() => choose(group === s ? "" : s)}
                >
                  <div className="row">
                    <Icon className={s} />
                    {t(s)}
                  </div>
                  <b>
                    {s === "active"
                      ? active.length
                      : active.reduce(
                          (n, p) =>
                            n + (p.counts[s as keyof typeof p.counts] || 0),
                          0,
                        )}
                  </b>
                </button>
              );
            })}
          </div>
          <Suspense fallback={<div className="agenda" aria-busy="true" />}>
            <Agenda key={group} filter={group} choose={choose} />
          </Suspense>
          <div className="row">
            <h2>{t(group === "active" ? "active" : "overviewAll")}</h2>
            <span className="count">{filtered.length}</span>
            <span className="grow" />
            <div className="search">
              <Search />
              <Input
                aria-label={t("searchProject")}
                placeholder={t("searchProject")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="projectTable">
            <div className="tableHead">
              <span>{t("name")}</span>
              <span>{t("latest")}</span>
              <span>{t("progress")}</span>
              <span />
            </div>
            {!filtered.length && (
              <p className="empty-search">{t("noProjects")}</p>
            )}
            {filtered.map((p) => (
              <button
                key={p.id}
                className="projectRow"
                onClick={() => go(p.id)}
              >
                <div className="row">
                  <Mark id={p.id} />
                  <div className="min-w-0">
                    <b>{p.name}</b>
                    <small>
                      {p.status === "ARCHIVED"
                        ? t("ARCHIVED")
                        : p.description || "#" + p.id}
                    </small>
                  </div>
                </div>
                <div className="excerpt">
                  {p.latest ? (
                    <>
                      <small>{p.latest.title}</small>
                      <span>{p.latest.content}</span>
                    </>
                  ) : (
                    "—"
                  )}
                </div>
                <Progress p={p} />
                <ChevronRight className="muted" />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
const projectViews = [
  ["board", Columns3],
  ["timeline", History],
  ["notes", BookOpen],
  ["reminders", Bell],
  ["experiments", FlaskConical],
  ["resources", Library],
] as const;
function Workspace({ board }: { board: Board }) {
  const { tid, view, data } = useApp();
  const [dialog, show] = useState(""),
    [expanded, expand] = useState(false),
    [move, ask] = useState<Move>();
  const task = allTasks(board).find((task) => task.id === tid);
  useLayoutEffect(() => {
    const active = document.querySelector<HTMLElement>(".tabs .activeTab");
    if (active && active.parentElement)
      active.parentElement.scrollLeft = Math.max(
        0,
        active.offsetLeft - active.parentElement.offsetLeft - 40,
      );
  }, [view]);
  function request(m: Move) {
    if (board.status !== "ACTIVE") return;
    if (m.status === m.task.status) {
      void moveTask(m).catch(ignore);
      return;
    }
    if (!transitions[m.task.status][m.status]) {
      toast.error(t("transition"));
      return;
    }
    if (
      (m.status === "IN_PROGRESS" || m.status === "DONE") &&
      m.task.waitingFor.length
    ) {
      toast.error(t("dependency"));
      return;
    }
    if (["IN_PROGRESS", "BLOCKED"].includes(m.task.status)) {
      void checkClaim(m.task)
        .then((ok) => {
          if (ok) ask(m);
          else go(board.id, m.task.id);
        })
        .catch(() => toast.error(t("server")));
      return;
    }
    ask(m);
  }
  return (
    <>
      <section className="projectHeader">
        <div className="row">
          <Mark id={board.id} />
          <h1>{board.name}</h1>
          {board.status === "ACTIVE" ? (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("editProject")}
              onClick={() => show("edit")}
            >
              <Pencil />
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (confirm(t("restoreWarn")))
                  void call("project_state", {
                    projectId: board.id,
                    version: board.version,
                    status: "ACTIVE",
                  }).catch(ignore);
              }}
            >
              {t("restoreProject")}
            </Button>
          )}
        </div>
        {board.description && (
          <div className="desc row">
            {expanded ||
            (board.description.length <= 48 &&
              !board.description.includes("\n")) ? (
              <Markdown value={board.description} />
            ) : (
              <pre className="truncate">
                <Links value={board.description} />
              </pre>
            )}
            {(board.description.length > 48 ||
              board.description.includes("\n")) && (
              <button className="link" onClick={() => expand(!expanded)}>
                {t(expanded ? "hide" : "more")}
              </button>
            )}
          </div>
        )}
        <div className="projectViews">
          <div className="tabs row">
            {projectViews.map(([key, Icon]) => (
              <button
                key={key}
                className={key === view ? "activeTab" : ""}
                aria-current={key === view ? "page" : undefined}
                onClick={() => go(board.id, 0, key)}
              >
                <Icon />
                {t(key)}
                {key === "board" && (
                  <span className="count">{allTasks(board).length}</span>
                )}
              </button>
            ))}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="moreViews"
                aria-label={t("projectViews")}
              >
                <ChevronDown />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="labMenu">
              {projectViews.map(([key, Icon]) => (
                <DropdownMenuItem
                  key={key}
                  onSelect={() => go(board.id, 0, key)}
                >
                  <Icon />
                  {t(key)}
                  {key === view && <Check className="ml-auto" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </section>
      {view === "board" ? (
        <Suspense fallback={<div className="welcome">…</div>}>
          <QuestBoard
            board={board}
            create={() => show("task")}
            request={request}
          />
        </Suspense>
      ) : view === "timeline" ? (
        <Suspense fallback={null}>
          <Timeline board={board} />
        </Suspense>
      ) : view === "experiments" ? (
        <Suspense fallback={null}>
          <Experiments key={location.search} board={board} />
        </Suspense>
      ) : view === "resources" ? (
        <Suspense fallback={null}>
          <Resources key={location.search} board={board} />
        </Suspense>
      ) : view === "notes" ? (
        <Suspense fallback={<p className="welcome">…</p>}>
          <Notes board={board} key={location.search} />
        </Suspense>
      ) : (
        <Suspense fallback={<p className="welcome">…</p>}>
          <Reminders key={location.search} />
        </Suspense>
      )}
      {dialog === "edit" && (
        <ProjectForm project={board} close={() => show("")} />
      )}
      {dialog === "task" && <TaskForm board={board} close={() => show("")} />}
      {task && data?.detail?.id === task.id && (
        <QuestDetail
          key={task.id}
          board={board}
          task={task}
          request={request}
        />
      )}
      {move && <MoveForm move={move} close={() => ask(undefined)} />}
    </>
  );
}
function Login() {
  return (
    <form
      className="login"
      onSubmit={async (e) => {
        e.preventDefault();
        const token = new FormData(e.currentTarget).get("token");
        const res = await fetch("/api/session", {
          method: "POST",
          headers: { Authorization: "Bearer " + token, "X-Tracker": "1" },
        }).catch(() => null);
        if (res?.ok) connect();
        else toast.error(t(res?.status === 401 ? "invalidToken" : "server"));
      }}
    >
      <div className="row controls">
        <Appearance />
      </div>
      <Wordmark />
      <Input
        aria-label={t("auth")}
        type="password"
        name="token"
        required
        placeholder={t("auth")}
      />
      <Button>{t("login")}</Button>
    </form>
  );
}
function App() {
  const { data, pid, view, prefs, auth, error } = useApp();
  const daily = view === "today" || view === "waiting";
  const seed = useLauncher((s) => s.capture);
  const menu = useLauncher((s) => s.commands);
  useLayoutEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === "z"
      ) {
        if (
          e.defaultPrevented ||
          e.isComposing ||
          useApp.getState().auth ||
          (e.target instanceof Element &&
            e.target.closest("input,textarea,select,[contenteditable]")) ||
          document.querySelector(
            '[role="dialog"][data-state="open"]:not(.details),[data-unsaved="true"],[role="menu"]',
          )
        )
          return;
        e.preventDefault();
        if (!e.repeat) void undo();
        return;
      }
      if (
        !(e.metaKey || e.ctrlKey) ||
        e.altKey ||
        e.isComposing ||
        e.key.toLowerCase() !== "k"
      )
        return;
      if (useApp.getState().auth) return;
      e.preventDefault();
      if (e.repeat) return;
      if (useLauncher.getState().commands) {
        commands(false);
        return;
      }
      if (
        document.querySelector(
          '[role="dialog"][data-state="open"]:not(.details),[data-unsaved="true"]',
        )
      )
        return;
      commands(true);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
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
            ) : !pid ? (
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
              data.board?.id === pid && (
                <Workspace key={pid} board={data.board} />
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
createRoot(document.getElementById("root")!).render(<App />);
connect();
