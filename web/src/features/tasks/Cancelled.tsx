import { useState } from "react";
import { Button } from "@/ui/button";
import { ignore, Modal } from "@/shared/editing/fields";
import { t } from "@/locales/strings";
import { type Board } from "@/state/model";
import { call } from "@/state/mutations";
import { useApp } from "@/state/store";

export function Cancelled({ board }: { board: Board }) {
  const [open, show] = useState(false);
  const rules = useApp((s) => s.data!.reminders.rules);
  return board.cancelled.length ? (
    <>
      <Button size="sm" variant="ghost" onClick={() => show(true)}>
        {t("cancelledTasks")} · {board.cancelled.length}
      </Button>
      {open && (
        <Modal title={t("cancelledTasks")} close={() => show(false)}>
          {board.cancelled.map((item) => (
            <div key={item.id} className="row wrap">
              <span className="grow">
                #{item.id} · {item.title}
              </span>
              <Button
                size="sm"
                onClick={() =>
                  void call("restore_task", {
                    taskId: item.id,
                    expectedVersion: item.version,
                    restoreRules:
                      rules.some(
                        (r) => r.spec.taskId === item.id && r.suspended,
                      ) && confirm(t("confirmRestore")),
                  })
                    .then(() => show(false))
                    .catch(ignore)
                }
              >
                {t("restore_task")}
              </Button>
            </div>
          ))}
        </Modal>
      )}
    </>
  ) : null;
}
