import type { CSSProperties } from "react";
import {
  Tag,
  AlignLeft,
  AlignJustify,
  MessageSquare,
  CircleDotDashed,
  Search,
  SlidersHorizontal,
  ListFilter,
  Plus,
  X,
  CalendarDays,
  UserRound,
  ChevronDown,
} from "lucide-react";
import { Popover } from "radix-ui";

import { allTasks, type Board } from "@/domain/board";
import { statuses } from "@/domain/tasks";
import { Cancelled } from "@/features/tasks/Cancelled";
import { t, categoryLabel } from "@/locales/strings";
import { blank, prefer, set, useApp } from "@/state/store";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { Choice } from "@/ui/choice";
import { Input } from "@/ui/input";
import { statusIcons } from "@/ui/statusIcons";
import { Toggle } from "@/ui/toggle";

import { viewName } from "./columns";
import { SavedViews } from "./SavedViews";
import { SelectButton } from "./Selection";

export function Filters({
  board,
  create,
}: {
  board: Board;
  create: () => void;
}) {
  const filter = useApp((s) => s.filter);
  const prefs = useApp((s) => s.prefs);
  const tasks = allTasks(board);
  const widthLabel = prefs.width ? prefs.width + "px" : t("autoWidth");
  const controls = {
    status: statuses,
    category: [...new Set(tasks.map((t) => t.category))],
    owner: [...new Set(tasks.map((t) => t.assignee || "~"))],
  };
  const count = Object.values(filter).filter(Boolean).length;
  return (
    <div className="toolbar row wrap">
      <div className="search">
        <Search />
        <Input
          aria-label={t("search")}
          placeholder={t("search")}
          value={filter.search}
          onChange={(e) =>
            set({ filter: { ...filter, search: e.target.value } })
          }
        />
      </div>
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button size="sm" variant="outline">
            <ListFilter />
            {t("filter")}
            {viewName(board, filter) ? (
              <span className="currentView truncate">
                {viewName(board, filter)}
              </span>
            ) : (
              count > 0 && <Badge>{count}</Badge>
            )}
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={7}
            collisionPadding={10}
            className="menuForm filterMenu"
            aria-label={t("filter")}
          >
            <div className="row">
              <b>{t("filter")}</b>
              <span className="grow" />
              <button
                type="button"
                className="link"
                disabled={!count}
                onClick={() => set({ filter: blank })}
              >
                {t("reset")}
              </button>
            </div>
            <Choice
              property
              name="status"
              icon={<CircleDotDashed />}
              value={filter.status}
              onChange={(status) => set({ filter: { ...filter, status } })}
              options={[
                { value: "", label: t("all") },
                ...controls.status.map((k) => {
                  const Icon = statusIcons[k];
                  return {
                    value: k,
                    label: t(k),
                    icon: <Icon className={k} />,
                    detail: String(board.columns[k].length),
                  };
                }),
              ]}
            />
            {(["category", "owner"] as const).map((k) => (
              <Choice
                key={k}
                property
                name={k}
                icon={k === "category" ? <Tag /> : <UserRound />}
                value={filter[k]}
                onChange={(v) => set({ filter: { ...filter, [k]: v } })}
                options={[
                  { value: "", label: t("all") },
                  ...controls[k].map((value) => ({
                    value,
                    label:
                      k === "category"
                        ? categoryLabel(value)
                        : value === "~"
                          ? t("unassigned")
                          : value,
                  })),
                ]}
              />
            ))}
            <Toggle
              label="searchBody"
              icon={<AlignLeft />}
              checked={!!filter.body}
              onChange={(body) => set({ filter: { ...filter, body } })}
            />
            <SavedViews board={board} />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button size="sm" variant="outline">
            <SlidersHorizontal />
            {t("layout")}
            <ChevronDown />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="center"
            sideOffset={7}
            collisionPadding={10}
            className="menuForm layoutMenu"
            aria-label={t("layout")}
          >
            <div className="field">
              <div className="row">
                <label htmlFor="lane-width">{t("width")}</label>
                <span className="grow" />
                {prefs.width && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => prefer({ width: undefined })}
                  >
                    {t("resetWidth")}
                  </button>
                )}
              </div>
              <div className="row">
                <input
                  id="lane-width"
                  style={
                    {
                      "--fill": ((prefs.width ?? 265) - 220) / 2 + "%",
                    } as CSSProperties
                  }
                  aria-valuetext={widthLabel}
                  type="range"
                  min={220}
                  max={420}
                  step="5"
                  value={prefs.width ?? 265}
                  onChange={(e) => prefer({ width: +e.target.value })}
                />
                <output htmlFor="lane-width">{widthLabel}</output>
              </div>
            </div>
            {(
              [
                ["compact", AlignJustify],
                ["owner", UserRound],
                ["due", CalendarDays],
                ["reasonLabel", MessageSquare],
              ] as const
            ).map(([k, Icon]) => (
              <Toggle
                key={k}
                label={k}
                icon={<Icon />}
                checked={prefs[k]}
                onChange={(v) => prefer({ [k]: v })}
              />
            ))}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {count > 0 && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("reset")}
          onClick={() => set({ filter: blank })}
        >
          <X />
        </Button>
      )}
      <span className="grow" />
      {board.status === "ACTIVE" && <SelectButton />}
      {board.status === "ACTIVE" && <Cancelled board={board} />}
      <Button
        disabled={board.status !== "ACTIVE"}
        size="sm"
        className="add"
        onClick={create}
      >
        <Plus />
        {t("newTask")}
      </Button>
    </div>
  );
}
