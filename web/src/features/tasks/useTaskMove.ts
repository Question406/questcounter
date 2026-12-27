import { alreadyReported } from "@/state/mutations";
import { useEffect, useRef } from "react";
import { checkClaim } from "./claims";
import { useState } from "react";
import { toast } from "sonner";
import { transitions, moveTask } from "./transitions";

import { t } from "@/locales/strings";
import { type Board, type Move } from "@/domain/board";
import { go } from "@/state/navigation";

export function useTaskMove(board: Board) {
  const [move, ask] = useState<Move>();
  const checking = useRef<AbortController | null>(null);
  useEffect(() => () => checking.current?.abort(), [board.id]);
  function request(m: Move) {
    checking.current?.abort();
    if (board.status !== "ACTIVE") return;
    if (m.status === m.task.status) {
      void moveTask(m).catch(alreadyReported);
      return;
    }
    if (!transitions[m.task.status][m.status]) {
      toast.error(t("transition"));
      return;
    }
    if (
      (m.status === "IN_PROGRESS" || m.status === "DONE") &&
      m.task.waitingFor.length
    ) {
      toast.error(t("dependency"));
      return;
    }
    if (["IN_PROGRESS", "BLOCKED"].includes(m.task.status)) {
      const current = new AbortController();
      checking.current = current;
      void checkClaim(m.task, current.signal)
        .then((ok) => {
          if (current.signal.aborted) return;
          if (ok) ask(m);
          else go({ projectId: board.id, taskId: m.task.id });
        })
        .catch(() => {
          if (!current.signal.aborted) toast.error(t("server"));
        });
      return;
    }
    ask(m);
  }
  return { request, move, dismiss: () => ask(undefined) };
}
