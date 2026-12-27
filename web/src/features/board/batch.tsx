import { readClaim } from "@/state/claims";
import { useProject } from "@/state/project";
import { localDate, plus } from "@/lib/dates";
import { createContext, useContext, useState, type ReactNode } from "react";
import {
  Check,
  SquareCheck,
  Tag,
  X,
  Pencil,
  Layers,
  Bell,
  CalendarClock,
  Flag,
} from "lucide-react";
import { toast } from "sonner";
import { allTasks, type Board, type Columns } from "@/domain/board";
import { type Task } from "@/domain/tasks";

import { call } from "@/state/mutations";
import { t, categories, categoryLabel } from "@/locales/strings";
import { Actions, Modal, ignore } from "@/shared/editing/fields";
import { Button } from "@/ui/button";
import { Choice, Toggle } from "@/ui/choices";
import { DateField } from "@/ui/calendar";
import { TimeField } from "@/ui/time";
import "./batch.css";

const Selection = createContext<{
  selected?: Task[];
  change: (items?: Task[]) => void;
}>({ change: () => {} });
export function SelectCards({ children }: { children: ReactNode }) {
  const [selected, change] = useState<Task[]>();
  return (
    <Selection.Provider value={{ selected, change }}>
      {children}
    </Selection.Provider>
  );
}
export function useSelectCard(task: Task) {
  const { selected, change } = useContext(Selection);
  const checked = !!selected?.some((x) => x.id === task.id);
  function toggle() {
    if (task.status === "DONE") return;
    change(
      checked
        ? selected?.filter((x) => x.id !== task.id)
        : [...(selected || []), task],
    );
  }
  return {
    selecting: !!selected,
    checked,
    toggle,
    mark: selected && task.status !== "DONE" && (
      <span className="batchMark">{checked && <Check />}</span>
    ),
  };
}
export function SelectButton() {
  const { change } = useContext(Selection);
  return (
    <Button
      size="icon-sm"
      variant="outline"
      title={t("batchMode")}
      aria-label={t("batchMode")}
      onClick={() => change([])}
    >
      <SquareCheck />
    </Button>
  );
}
export function BatchTools({
  board,
  visible,
  children,
}: {
  board: Board;
  visible: Columns;
  children: ReactNode;
}) {
  const { selected, change } = useContext(Selection);
  const [editing, show] = useState(false);
  if (!selected) return children;
  const list = Object.values(visible)
    .flat()
    .filter((x) => x.status !== "DONE");
  const stale = selected.some(
    (t) => !list.some((x) => t.id === x.id && t.version === x.version),
  );
  const all = selected.length === list.length && !stale;
  return (
    <div className="toolbar row wrap batchBar">
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={t("close")}
        onClick={() => change()}
      >
        <X />
      </Button>
      <b>{t("batchCount", { count: selected.length })}</b>
      <Button size="sm" variant="ghost" onClick={() => change(all ? [] : list)}>
        <SquareCheck />
        {all ? t("batchDeselect") : t("batchAll")}
      </Button>
      <span className="grow" />
      {stale ? (
        <small role="alert">{t("batchOutdated")}</small>
      ) : selected.length > 200 ? (
        <small role="alert">{t("batchLimit")}</small>
      ) : null}
      <Button
        size="sm"
        disabled={!selected.length || stale || selected.length > 200}
        onClick={() => show(true)}
      >
        <Pencil />
        {t("batch_tasks")}
      </Button>
      {editing && (
        <BatchEditor
          board={board}
          selected={selected}
          stale={stale}
          close={(saved = false) => {
            show(false);
            if (saved) change();
          }}
        />
      )}
    </div>
  );
}
function BatchEditor({
  board,
  selected,
  stale,
  close,
}: {
  board: Board;
  selected: Task[];
  stale: boolean;
  close: (ok?: boolean) => void;
}) {
  const [due, setDue] = useState<string>(),
    [plan, setPlan] = useState<string>(),
    [category, setCategory] = useState(""),
    [day, setDay] = useState(""),
    [time, setTime] = useState("09:00");
  const rules = useProject().reminders.rules;
  const [existing] = useState(() =>
    rules
      .filter(
        (r) =>
          r.inboxOnly &&
          r.enabled &&
          !r.captureClosed &&
          !r.archived &&
          r.nextAt &&
          r.nextAt * 1000 > Date.now() &&
          r.spec.frequency === "once" &&
          selected.some((x) => x.id === r.captureId),
      )
      .sort((a, b) => a.id - b.id),
  );
  const [mode, action] = useState("");
  const firstAt = mode && mode !== "clear" && day ? day + "T" + time : "";
  const past = !!firstAt && +new Date(firstAt) <= Date.now();
  const dirty = due !== undefined || plan !== undefined || !!category || !!mode;
  async function save() {
    if (stale || past || !dirty) return;
    await call("batch_tasks", {
      projectId: board.id,
      selection: selected.map(({ id, version }) => ({
        id,
        version,
        alerts: existing
          .filter((r) => r.captureId === id)
          .map(({ id, version }) => ({ id, version })),
        claimToken: readClaim(id),
      })),
      plan,
      due,
      category: category || undefined,
      firstAt,
      replaceAlerts: mode === "clear" || mode === "replace",
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    close(true);
    toast.success(t("saved"));
  }
  return (
    <Modal title={t("batch_tasks")} icon={<Layers />} close={() => close()}>
      <form
        className="batchForm"
        onSubmit={(e) => {
          e.preventDefault();
          void save().catch(ignore);
        }}
      >
        <div className="batchSummary">
          <b>{t("batchCount", { count: selected.length })}</b>
          <span className="truncate">
            {selected
              .slice(0, 4)
              .map((x) => x.title)
              .join(" · ")}
          </span>
        </div>
        <div className="properties">
          <Toggle
            label="batchPlan"
            icon={<CalendarClock />}
            checked={plan !== undefined}
            onChange={(v) => setPlan(v ? localDate().slice(0, 10) : undefined)}
          />
          {plan !== undefined && (
            <DateField name="planOn" property value={plan} onChange={setPlan} />
          )}
          <Toggle
            label="batchDue"
            icon={<Flag />}
            checked={due !== undefined}
            onChange={(v) =>
              setDue(v ? plus(localDate().slice(0, 10), 1) : undefined)
            }
          />
          {due !== undefined && (
            <DateField name="due" property value={due} onChange={setDue} />
          )}
          {(plan === "" || due === "") && (
            <small className="muted">{t("batchClear")}</small>
          )}
          {selected.every((t) => t.status === "TODO") ? (
            <Choice
              name="category"
              property
              icon={<Tag />}
              value={category}
              onChange={setCategory}
              options={[
                { value: "", label: t("batchKeep") },
                ...Array.from(
                  new Set([
                    ...categories,
                    ...allTasks(board).map((x) => x.category),
                  ]),
                ).map((value) => ({ value, label: categoryLabel(value) })),
              ]}
            />
          ) : (
            <small className="muted">{t("batchCategory")}</small>
          )}
          {existing.length ? (
            <>
              <Choice
                name="captureAlarm"
                property
                icon={<Bell />}
                value={mode}
                onChange={(v) => {
                  action(v);
                  if (!day) setDay(plus(localDate().slice(0, 10), 1));
                }}
                options={[
                  { value: "", label: t("batchKeep") },
                  { value: "add", label: t("batchAlarm") },
                  { value: "replace", label: t("batchReplace") },
                  { value: "clear", label: t("batchRemove") },
                ]}
              />
              <small className="muted">
                {t("batchExisting", { count: existing.length })}
              </small>
            </>
          ) : (
            <Toggle
              icon={<Bell />}
              label="batchAlarm"
              checked={!!mode}
              onChange={(v) => {
                action(v ? "add" : "");
                setDay(v ? plus(localDate().slice(0, 10), 1) : "");
              }}
            />
          )}
          {mode && mode !== "clear" && day && (
            <>
              <DateField
                property
                name="captureAlarm"
                required
                value={day}
                onChange={setDay}
              />
              <TimeField name="pickTime" value={time} onChange={setTime} />
            </>
          )}
        </div>
        {(past || stale) && (
          <p role="alert">{t(past ? "past" : "batchOutdated")}</p>
        )}
        <Actions
          close={() => close()}
          submit="batchApply"
          disabled={!dirty || past || stale}
        />
      </form>
    </Modal>
  );
}
