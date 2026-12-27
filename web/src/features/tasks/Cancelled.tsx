import { useState } from "react";

import type { Board } from "@/domain/board";
import { t } from "@/locales/strings";
import { Modal } from "@/shared/editing/fields";
import { call, alreadyReported } from "@/state/mutations";
import { useProject } from "@/state/project";
import { Button } from "@/ui/button";

export function Cancelled({ board }: { board: Board }) {
  const [open, show] = useState(false);
  const rules = useProject().reminders.rules;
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
                    .catch(alreadyReported)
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
