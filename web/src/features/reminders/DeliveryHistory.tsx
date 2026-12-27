import { useProject } from "@/state/project";
import { useState } from "react";
import { CheckCircle2, RotateCw } from "lucide-react";
import { Button } from "@/ui/button";
import { Toggle } from "@/ui/toggle";
import { ignore } from "@/shared/editing/fields";
import { go } from "@/state/navigation";
import { call } from "@/state/mutations";
import { t, deliveryResult, stamp } from "@/locales/strings";

export function DeliveryHistory({
  filter,
  select,
}: {
  filter: number;
  select: (id: number) => void;
}) {
  const {
    board,
    reminders: { rules, deliveries },
  } = useProject();
  const active = board.status === "ACTIVE";
  const [failed, only] = useState(false);
  const logs = deliveries.filter(
    (d) =>
      (!filter || d.ruleId === filter) &&
      (!failed || (d.status === "pending" && d.attempts > 0)),
  );
  return (
    <>
      {" "}
      <div className="row wrap">
        <h2>{t("results")}</h2>
        <small>{t("recentLog")}</small>
        <span className="grow" />
        <Toggle label="failures" checked={failed} onChange={only} />
      </div>
      {!logs.length && <p className="muted">{t("none")}</p>}
      {logs.map((d) => (
        <div key={d.id} className="log">
          <div className="row wrap">
            {d.status === "sent" ? (
              <CheckCircle2 className="DONE" />
            ) : (
              <RotateCw className="BLOCKED" />
            )}
            <button
              className="link"
              onClick={() => {
                if (d.taskId) {
                  go({
                    projectId: board.id,
                    taskId: d.taskId,
                    view: "reminders",
                  });
                  return;
                }
                select(d.ruleId);
              }}
            >
              {d.title} · #{d.ruleId}
            </button>
            {d.target === "board" ? t("inbox") : d.target}
            <span className="grow" />
            {t(d.status === "cancelled" ? "stopped" : d.status)}
            {d.lastResult &&
              d.status !== "cancelled" &&
              " · " + deliveryResult(d.lastResult)}
          </div>
          <small>
            {stamp(d.due)} · {d.eventId} · {t("attempts")} {d.attempts}{" "}
            {d.retryAt && t("retry") + " " + stamp(d.retryAt)}
          </small>
          {active && d.target !== "board" && d.status === "pending" && (
            <div className="row">
              {(["retry", "cancel"] as const).map((status) => (
                <Button
                  key={status}
                  variant="outline"
                  size="sm"
                  disabled={
                    status === "retry" &&
                    !rules.find((r) => r.id === d.ruleId)?.enabled
                  }
                  onClick={() =>
                    void call("delivery_action", {
                      projectId: board.id,
                      deliveryId: d.id,
                      attempts: d.attempts,
                      status,
                    }).catch(ignore)
                  }
                >
                  {t(status === "retry" ? "retryNow" : "stopRetry")}
                </Button>
              ))}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
