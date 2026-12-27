import type { PlanOrder, ChecklistEdit } from "@/api/taskCommands";
import { localDate, plus } from "@/lib/dates";
import { useState, type ReactNode } from "react";
import {
  Bell,
  Check,
  ListChecks,
  MessagesSquare,
  Pencil,
  Plus,
  X,
} from "lucide-react";
import {
  type Task,
  type Followup,
  type AgendaTask,
  type CheckItem,
} from "@/domain/tasks";
import { useApp } from "@/state/store";
import { call } from "@/state/mutations";
import { t, stamp, type MessageKey } from "@/locales/strings";
import { Modal, Actions, ignore } from "@/shared/editing/fields";
import { DateField } from "@/ui/calendar";
import { TimeField } from "@/ui/time";
import { Input } from "@/ui/input";
import { Button } from "@/ui/button";
import "./taskPlan.css";

export function plan(
  task: Pick<AgendaTask, "id" | "version">,
  planDate: string,
  order: PlanOrder = {},
) {
  return call("plan_task", {
    taskId: task.id,
    expectedVersion: task.version,
    planDate,
    ...order,
  }).catch(ignore);
}
export function ActionIcon({
  label,
  children,
  click,
  disabled = false,
  active = false,
}: {
  label: MessageKey;
  children: ReactNode;
  click: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  const busy = useApp((s) => s.pending);
  return (
    <button
      type="button"
      className={"actionIcon" + (active ? " isActive" : "")}
      title={t(label)}
      aria-label={t(label)}
      onClick={click}
      disabled={busy || disabled}
    >
      {children}
    </button>
  );
}

export function FollowEditor({
  taskId,
  version,
  initial,
  close,
}: {
  taskId: number;
  version: number;
  initial?: Followup;
  close: () => void;
}) {
  const [base] = useState(version);
  const [person, contact] = useState(initial?.person ?? "");
  const [subject, describe] = useState(initial?.subject ?? "");
  const [day, choose] = useState(
    initial?.firstAt.slice(0, 10) ?? plus(localDate().slice(0, 10), 1),
  );
  const [time, schedule] = useState(initial?.firstAt.slice(11) ?? "09:00");
  const zone =
    initial?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const changed =
    person !== (initial?.person ?? "") ||
    subject !== (initial?.subject ?? "") ||
    (day + "T" + time !== initial?.firstAt && !!initial);
  return (
    <Modal
      title={t(initial ? "followChange" : "followAdd")}
      icon={<MessagesSquare />}
      close={close}
    >
      <form
        className="followForm"
        data-unsaved={changed}
        onSubmit={(e) => {
          e.preventDefault();
          void call("save_followup", {
            taskId,
            expectedVersion: base,
            ruleId: initial?.ruleId,
            person: person.trim(),
            title: subject.trim(),
            firstAt: day + "T" + time,
            timezone: zone,
          })
            .then(close)
            .catch(ignore);
        }}
      >
        <Input
          autoFocus
          required
          maxLength={60}
          aria-label={t("followPerson")}
          placeholder={t("followPerson")}
          value={person}
          onChange={(e) => contact(e.target.value)}
        />
        <Input
          required
          maxLength={130}
          aria-label={t("followWhat")}
          placeholder={t("followWhat")}
          value={subject}
          onChange={(e) => describe(e.target.value)}
        />
        <div className="properties">
          <DateField
            property
            required
            name="followOn"
            value={day}
            onChange={choose}
          />
          <TimeField name="followAt" value={time} onChange={schedule} />
        </div>
        <small className="followNote">
          <Bell />
          {zone} · {t("followNote")}
        </small>
        <Actions
          close={close}
          disabled={
            !day ||
            !time ||
            !subject.trim() ||
            !person.trim() ||
            (!!initial && !changed)
          }
        />
      </form>
    </Modal>
  );
}
export function FollowActions({ item }: { item: Followup }) {
  const [show, edit] = useState(false);
  const busy = useApp((s) => s.pending);
  return (
    <div className="row followButtons">
      <ActionIcon label="followChange" click={() => edit(true)}>
        <Pencil />
      </ActionIcon>
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() =>
          void call("resolve_followup", {
            taskId: item.taskId,
            ruleId: item.ruleId,
            expectedVersion: item.version,
          }).catch(ignore)
        }
      >
        <Check />
        {t("followDone")}
      </Button>
      {show && (
        <FollowEditor
          taskId={item.taskId}
          version={item.version}
          initial={item}
          close={() => edit(false)}
        />
      )}
    </div>
  );
}

function Checklist({
  task,
  items,
  editable,
}: {
  task: Task;
  items: CheckItem[];
  editable: boolean;
}) {
  const [draft, set] = useState<{
    id?: number;
    title: string;
    version: number;
  }>();
  const busy = useApp((s) => s.pending);
  function save(
    changes: ChecklistEdit,
    op: "save_check_item" | "delete_check_item" = "save_check_item",
  ) {
    return call(op, {
      taskId: task.id,
      expectedVersion: task.version,
      ...changes,
    });
  }
  const [pending, preview] = useState<{ id: number; checked: boolean }>();
  const checked = (item: CheckItem) =>
    pending?.id === item.id ? pending.checked : !!item.checked;
  const done = items.filter(checked).length;
  if (!editable && !items.length) return null;
  return (
    <section className="taskExtras">
      <div className="row">
        <ListChecks />
        <strong>{t("sublist")}</strong>
        {!!items.length && (
          <>
            <span className="checkMeter">
              <span style={{ width: (100 * done) / items.length + "%" }} />
            </span>
            <small>
              {done}/{items.length}
            </small>
          </>
        )}
        <span className="grow" />
        {editable && !draft && (
          <button
            className="addDetail"
            onClick={() => set({ title: "", version: task.version })}
          >
            <Plus />
            {t("subAdd")}
          </button>
        )}
      </div>
      {items.map((i) => (
        <div key={i.id} className="subtaskRow">
          <label>
            <input
              type="checkbox"
              checked={checked(i)}
              disabled={!editable || busy}
              onChange={(e) => {
                const value = e.target.checked;
                preview({ id: i.id, checked: value });
                void save({ itemId: i.id, checked: value })
                  .catch(ignore)
                  .finally(() => preview(undefined));
              }}
            />
            <span>{i.title}</span>
          </label>
          {editable && (
            <>
              <ActionIcon
                label="subEdit"
                disabled={!!draft}
                click={() =>
                  set({ id: i.id, title: i.title, version: task.version })
                }
              >
                <Pencil />
              </ActionIcon>
              <ActionIcon
                label="subRemove"
                disabled={!!draft}
                click={() => {
                  if (confirm(t("subRemove") + " · " + i.title))
                    void save({ itemId: i.id }, "delete_check_item").catch(
                      ignore,
                    );
                }}
              >
                <X />
              </ActionIcon>
            </>
          )}
        </div>
      ))}
      {draft && (
        <form
          className="checkDraft"
          data-unsaved={!!draft.title}
          onSubmit={(e) => {
            e.preventDefault();
            void save({
              itemId: draft.id,
              title: draft.title.trim(),
              expectedVersion: draft.id ? draft.version : task.version,
            })
              .then(() => set(undefined))
              .catch(ignore);
          }}
        >
          <Input
            required
            autoFocus
            aria-label={t(draft.id ? "subEdit" : "subAdd")}
            maxLength={300}
            placeholder={t("subAdd")}
            value={draft.title}
            onChange={(e) => set({ ...draft, title: e.target.value })}
          />
          <Button
            type="submit"
            size="icon-sm"
            aria-label={t("save")}
            disabled={busy || !draft.title.trim()}
          >
            <Check />
          </Button>
          <ActionIcon label="cancel" click={() => set(undefined)}>
            <X />
          </ActionIcon>
        </form>
      )}
    </section>
  );
}

export default function TaskPlan({
  task,
  active,
}: {
  task: Task;
  active: boolean;
}) {
  const detail = useApp((s) => s.data?.detail);
  const [adding, add] = useState(false);
  if (!detail || detail.id !== task.id) return null;
  const editable = active && task.status !== "DONE";
  return (
    <>
      {editable && (
        <div className="planField">
          <DateField
            property
            name="planOn"
            value={task.planDate}
            onChange={(v) => void plan(task, v)}
          />
        </div>
      )}
      <Checklist
        task={task}
        items={detail.checklist ?? []}
        editable={editable}
      />
      {(editable || detail.followups?.length > 0) && (
        <section className="taskExtras">
          <div className="row">
            <MessagesSquare />
            <strong>{t("waitingList")}</strong>
            <span className="grow" />
            {editable && (
              <button className="addDetail" onClick={() => add(true)}>
                <Plus />
                {t("followAdd")}
              </button>
            )}
          </div>
          {detail.followups?.map((f) => (
            <div className="followMini" key={f.ruleId}>
              <div>
                <strong>{f.person}</strong> · {f.subject}
                <small>{stamp(f.followAt)}</small>
              </div>
              {editable && <FollowActions item={f} />}
            </div>
          ))}
          {adding && (
            <FollowEditor
              version={task.version}
              taskId={task.id}
              close={() => add(false)}
            />
          )}
        </section>
      )}
    </>
  );
}
