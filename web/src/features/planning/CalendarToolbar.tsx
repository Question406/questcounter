import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Layers,
  PanelLeftOpen,
  Menu,
  Plus,
  Eye,
  EyeOff,
} from "lucide-react";
import type { ProjectInfo } from "@/domain/projects";
import { ProjectName, ProjectMark } from "@/features/projects/ProjectMark";
import { t } from "@/locales/strings";
import { DateMenu } from "@/ui/calendar";
import { Picker } from "@/ui/property";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
} from "@/ui/dropdown-menu";
import { useCalendar } from "./CalendarCard";
import { modes } from "./calendarRange";
export type Mode = (typeof modes)[number];

export function ProjectFilter({
  projects,
  selected,
  filter,
  hide,
  toggle,
}: {
  projects: ProjectInfo[];
  selected: number[];
  filter: (ids: number[]) => void;
  hide: boolean;
  toggle: () => void;
}) {
  const only =
    selected.length === 1
      ? projects.find((p) => p.id === selected[0])
      : undefined;
  const label =
    only?.name ||
    (selected.length
      ? t("calSelected", { count: selected.length })
      : t("calAll"));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="calFilter"
          data-filtered={!!selected.length}
          title={label}
          aria-label={t("projects")}
        >
          {only ? <ProjectMark project={only} compact /> : <Layers />}
          <span>{label}</span>
          <ChevronDown />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="calFilterMenu">
        <DropdownMenuCheckboxItem
          checked={!selected.length}
          onCheckedChange={() => filter([])}
        >
          {t("calAll")}
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        {projects.map((p) => (
          <DropdownMenuCheckboxItem
            key={p.id}
            checked={selected.includes(p.id)}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={(on) =>
              filter(
                on ? [...selected, p.id] : selected.filter((id) => id !== p.id),
              )
            }
          >
            <span className="truncate">
              <ProjectName project={p} />
            </span>
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked={hide} onCheckedChange={toggle}>
          {t("calHide")}
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
export function ShowDone({
  hide,
  toggle,
}: {
  hide: boolean;
  toggle: () => void;
}) {
  return (
    <button className="calShowDone" onClick={toggle}>
      {hide ? <Eye /> : <EyeOff />}
      {t(hide ? "calShow" : "calHide")}
    </button>
  );
}
export function CalendarToolbar({
  date,
  mode,
  heading,
  marks,
  change,
  move,
  jump,
  openMenu,
  showPool,
  poolCount,
  children,
}: {
  date: string;
  mode: Mode;
  heading: string;
  marks: string[];
  change: (mode: Mode) => void;
  move: (n: number) => void;
  jump: (d: string) => void;
  openMenu: () => void;
  showPool: () => void;
  poolCount: number;
  children: React.ReactNode;
}) {
  const { today, add } = useCalendar();
  return (
    <div className="calToolbar">
      <div className="calMobileNav">
        <button aria-label={t("menu")} onClick={openMenu}>
          <Menu />
        </button>
        <button aria-label={t("calExpand")} onClick={showPool}>
          <PanelLeftOpen />
          {poolCount}
        </button>
      </div>
      <div className="calMove">
        <button className="calToday" onClick={() => jump(today)}>
          {t("today")}
        </button>
        <button aria-label={t("calPrev")} onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
        <button aria-label={t("calNext")} onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </div>
      <h1>
        <Picker
          plain
          tall
          panel="datePanel"
          label="calJump"
          description={heading}
          focus=".pickerEntry input"
          trigger={
            <span className="calJump">
              {heading}
              <ChevronDown />
            </span>
          }
        >
          {(close) => (
            <DateMenu
              name="calJump"
              value={date}
              today={today}
              marks={marks}
              required
              onChange={(d) => {
                if (d) jump(d);
                close();
              }}
            />
          )}
        </Picker>
      </h1>
      <div className="calModes">
        {modes.map((m) => (
          <button key={m} aria-pressed={mode === m} onClick={() => change(m)}>
            {t(m)}
          </button>
        ))}
      </div>
      {children}
      <button
        className="calNew"
        aria-label={t("newTask")}
        onClick={() => add(date)}
      >
        <Plus />
        <span>{t("newTask")}</span>
      </button>
    </div>
  );
}
