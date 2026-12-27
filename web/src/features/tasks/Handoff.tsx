import { useState } from "react";

import type { Task } from "@/domain/tasks";
import { t } from "@/locales/strings";
import { Actions, Field, Modal } from "@/shared/editing/fields";
import { call, alreadyReported } from "@/state/mutations";
import { Input } from "@/ui/input";
import { Textarea } from "@/ui/textarea";

export default function Handoff({
  task,
  close,
}: {
  task: Task;
  close: () => void;
}) {
  const [base] = useState(task);
  const [assignee, set] = useState(task.assignee),
    [note, write] = useState(""),
    [confirmed, confirm] = useState(false);
  const stale = base.version !== task.version;
  return (
    <Modal title={t("handoff")} close={close}>
      <form
        data-unsaved={!!note || assignee !== base.assignee}
        onSubmit={(e) => {
          e.preventDefault();
          if (!confirmed || stale) return;
          void call("handoff_task", {
            taskId: task.id,
            expectedVersion: base.version,
            assignee,
            note,
          })
            .then(close)
            .catch(alreadyReported);
        }}
      >
        <p>
          #{base.id} · {base.title} · {base.assignee}
        </p>
        <Field label="owner">
          <Input
            required
            value={assignee}
            onChange={(e) => set(e.target.value)}
          />
        </Field>
        <Field label="handReason">
          <Textarea
            required
            value={note}
            onChange={(e) => write(e.target.value)}
          />
        </Field>
        <label className="row">
          <input
            required
            type="checkbox"
            checked={confirmed}
            onChange={(e) => confirm(e.target.checked)}
          />
          {t("confirmTransfer")}
        </label>
        {stale && <div role="alert">{t("conflict")}</div>}
        <Actions
          close={close}
          submit="handoff"
          disabled={stale || !confirmed || !note.trim()}
        />
      </form>
    </Modal>
  );
}
