import { useProject } from "@/state/project";
import { CalendarClock } from "lucide-react";
import { Badge } from "@/ui/badge";
import { ignore } from "@/shared/editing/fields";
import { type Rule, type Spec } from "@/domain/reminders";
import { Button } from "@/ui/button";
import { go } from "@/state/navigation";
import { call } from "@/state/mutations";
import { t, stamp, weekdays } from "@/locales/strings";

function timing(s: Spec) {
  if (s.taskId)
    return (
      t("linked", { id: s.taskId, days: s.beforeDays || 0 }) +
      " · " +
      s.localTime
    );
  if (s.frequency === "once")
    return t("once") + " · " + s.firstAt.replace("T", " ");
  if (s.frequency === "days")
    return (
      (s.interval === 1
        ? t("everyDay")
        : t("everyDays", { count: s.interval })) +
      " · " +
      s.localTime
    );
  return (
    t("weekly") +
    " " +
    s.weekdays.map((i) => weekdays()[i]).join(", ") +
    " · " +
    s.localTime
  );
}

export type RuleEdit = { rule?: Rule; copy?: Rule };
export function RuleCard({
  rule: r,
  edit,
  taskIds,
  waiting,
}: {
  rule: Rule;
  edit: (value: RuleEdit) => void;
  taskIds: ReadonlySet<number>;
  waiting: number;
}) {
  const {
    board,
    notifications: { channels },
  } = useProject();
  const active = board.status === "ACTIVE";
  function setRuleState(enabled: boolean, archived = false) {
    if (archived && !confirm(t("archiveRule"))) return;
    void call("rule_state", {
      projectId: board.id,
      ruleId: r.id,
      version: r.version,
      enabled,
      archived,
    }).catch(ignore);
  }
  const s = r.spec,
    relatedTask = s.taskId ?? r.captureId;
  return (
    <article className="record">
      <div className="row wrap">
        <CalendarClock />
        <b>{s.title}</b>
        <Badge variant="secondary">
          {t(
            r.archived
              ? "ARCHIVED"
              : !r.enabled
                ? "off"
                : !r.nextAt
                  ? "done"
                  : "enabled",
          )}
        </Badge>
        {!!waiting && <Badge>{t("pendingCount", { count: waiting })}</Badge>}
        {!!relatedTask && taskIds.has(relatedTask) && (
          <button
            className="link"
            onClick={() =>
              go({
                projectId: board.id,
                taskId: relatedTask,
                view: "reminders",
              })
            }
          >
            #{relatedTask}
          </button>
        )}
      </div>
      <p>
        {timing(s)} · {s.timezone}
      </p>
      {!!r.enabled && r.nextAt && (
        <p>
          {t("next")} · {stamp(r.nextAt, s.timezone)} {s.timezone}
        </p>
      )}
      <div className="row wrap">
        {s.board && <Badge variant="outline">{t("inbox")}</Badge>}
        {s.channelIds?.map((id) => {
          const c = channels.find((x) => x.id === id);
          return (
            <Badge key={id} variant="outline">
              {c?.name}
              {(!c?.enabled || !c.allowed) && " · " + t("off")}
            </Badge>
          );
        })}
      </div>
      {active && !r.captureClosed && (
        <div className="row wrap">
          {r.archived ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setRuleState(false)}
            >
              {t("restore")}
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => edit({ rule: r })}
              >
                {t("edit")}
              </Button>
              {r.nextAt || waiting || !r.enabled ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setRuleState(!r.enabled)}
                >
                  {t(r.enabled ? "pause" : "resume")}
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => edit({ copy: r })}
              >
                {t("duplicateRule")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setRuleState(false, true)}
              >
                {t("archive")}
              </Button>
            </>
          )}
        </div>
      )}
    </article>
  );
}
