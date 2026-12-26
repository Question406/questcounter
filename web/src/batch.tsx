import { createContext, useContext, useState, type ReactNode } from "react";
import { Check, SquareCheck, Tag, X, Pencil, Layers } from "lucide-react";
import { toast } from "sonner";
import {
  allTasks,
  call,
  type Board,
  type Columns,
  type Task,
  localDate,
} from "./store";
import { t, categories, categoryLabel } from "./strings";
import { Actions, Modal, ignore } from "./forms";
import { Button } from "./ui/button";
import { Choice, Toggle } from "./ui/choices";
import { DateField, plus } from "./ui/calendar";
import { TimeField } from "./ui/time";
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
        {all ? t("reset") : t("batchAll")}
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
  const firstAt = day ? day + "T" + time : "";
  const past = !!firstAt && +new Date(firstAt) <= Date.now();
  const dirty = due !== undefined || plan !== undefined || !!category || !!day;
  async function save() {
    if (stale || past || !dirty) return;
    await call("batch_tasks", {
      projectId: board.id,
      selection: selected.map(({ id, version }) => ({
        id,
        version,
        claimToken: localStorage.getItem("claim-" + id) || undefined,
      })),
      plan,
      due,
      category: category || undefined,
      firstAt,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    close(true);
    toast.success(t("saved"));
  }
  return (
    <Modal title={t("batch_tasks")} icon={<Layers />} close={() => close()}>
      <form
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
            checked={plan !== undefined}
            onChange={(v) => setPlan(v ? localDate().slice(0, 10) : undefined)}
          />
          {plan !== undefined && (
            <DateField name="planOn" property value={plan} onChange={setPlan} />
          )}
          <Toggle
            label="batchDue"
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
          <Toggle
            label="batchAlarm"
            checked={!!day}
            onChange={(v) => setDay(v ? plus(localDate().slice(0, 10), 1) : "")}
          />
          {day && (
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
