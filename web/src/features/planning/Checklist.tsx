import { ActionIcon } from "./ActionIcon";
import type { ChecklistEdit } from "@/api/taskCommands";
import { useState } from "react";
import { Check, ListChecks, Pencil, Plus, X } from "lucide-react";
import { type Task, type CheckItem } from "@/domain/tasks";
import { useApp } from "@/state/store";
import { call } from "@/state/mutations";
import { t } from "@/locales/strings";
import { ignore } from "@/shared/editing/fields";
import { Input } from "@/ui/input";
import { Button } from "@/ui/button";

export function Checklist({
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
