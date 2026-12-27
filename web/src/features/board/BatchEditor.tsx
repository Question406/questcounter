import { useState } from "react";
import { Tag, Layers, Bell, CalendarClock, Flag } from "lucide-react";
import { toast } from "sonner";

import { allTasks, type Board } from "@/domain/board";
import type { Task } from "@/domain/tasks";
import { localDate, plus } from "@/lib/dates";
import { t, categories, categoryLabel } from "@/locales/strings";
import { Actions, Modal } from "@/shared/editing/fields";
import { readClaim } from "@/state/claims";
import { call, alreadyReported } from "@/state/mutations";
import { useProject } from "@/state/project";
import { DateField } from "@/ui/calendar";
import { Choice } from "@/ui/choice";
import { TimeField } from "@/ui/time";
import { Toggle } from "@/ui/toggle";

export function BatchEditor({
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
          void save().catch(alreadyReported);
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
