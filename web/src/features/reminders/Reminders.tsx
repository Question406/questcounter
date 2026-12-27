import { useApp } from "@/state/store";
import { useProject } from "@/state/project";
import { useState, useEffect } from "react";
import { startReminder, useLauncher } from "@/state/launcher";
import {
  CalendarClock,
  ListFilter,
  Plus,
  CheckCircle2,
  RotateCw,
  Settings2,
} from "lucide-react";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { Choice } from "@/ui/choice";
import { Toggle } from "@/ui/toggle";
import { ignore } from "@/shared/editing/fields";
import { type Rule, type Spec } from "@/domain/reminders";
import { allTasks } from "@/domain/board";
import { go } from "@/state/navigation";

import { call } from "@/state/mutations";
import { t, deliveryResult, stamp, weekdays } from "@/locales/strings";
import { ChannelSettings } from "./channels";
import { RuleForm } from "./RuleForm";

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
export function Reminders() {
  const {
    board,
    reminders: { rules, deliveries },
    notifications: { channels },
  } = useProject();
  const ruleId = useApp((s) => s.ruleId);
  const [editing, edit] = useState<{ rule?: Rule; copy?: Rule }>();
  const [settings, manage] = useState(false),
    [archive, show] = useState(
      () => !!rules.find((r) => r.id === ruleId)?.archived,
    ),
    [failed, only] = useState(false);
  const [filter, select] = useState(() => ruleId || 0);
  const active = board.status === "ACTIVE";
  const launch = useLauncher((s) => s.reminder);
  useEffect(() => {
    if (launch && launch === board.id) {
      startReminder(0);
      if (active) edit({});
    }
  }, [launch, board.id, active]);
  const list = rules.filter(
    (r) => !!r.archived === archive && (!filter || filter === r.id),
  );
  const logs = deliveries.filter(
    (d) =>
      (!filter || d.ruleId === filter) &&
      (!failed || (d.status === "pending" && d.attempts > 0)),
  );
  function state(r: Rule, enabled: boolean, archived = false) {
    if (archived && !confirm(t("archiveRule"))) return;
    void call("rule_state", {
      projectId: board.id,
      ruleId: r.id,
      version: r.version,
      enabled,
      archived,
    }).catch(ignore);
  }
  return (
    <div className="records">
      <div className="row wrap">
        <h2>{t("rules")}</h2>
        <span className="count">{list.length}</span>
        <span className="grow" />
        {active && (
          <>
            <Button size="sm" variant="outline" onClick={() => manage(true)}>
              <Settings2 />
              {t("channelSettings")}
            </Button>
            <Button size="sm" onClick={() => edit({})}>
              <Plus />
              {t("addRule")}
            </Button>
          </>
        )}
      </div>
      <div className="row wrap">
        <Choice
          name="ruleFilter"
          labeled={false}
          compact
          value={String(filter)}
          icon={<ListFilter />}
          search="findOption"
          options={[
            { value: "0", label: t("allRules") },
            ...rules.map((r) => ({
              value: String(r.id),
              label: "#" + r.id + " · " + r.spec.title,
            })),
          ]}
          onChange={(v) => {
            const id = +v;
            select(id);
            if (id) show(!!rules.find((r) => r.id === id)?.archived);
          }}
        />
        <Toggle
          label="ARCHIVED"
          checked={archive}
          onChange={(v) => {
            show(v);
            select(0);
          }}
        />
      </div>
      {!list.length && <p className="muted">{t("none")}</p>}
      {list.map((r) => {
        const s = r.spec,
          relatedTask = s.taskId ?? r.captureId,
          waiting = deliveries.filter(
            (d) =>
              d.ruleId === r.id && ["pending", "sending"].includes(d.status),
          ).length;
        return (
          <article className="record" key={r.id}>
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
              {!!waiting && (
                <Badge>{t("pendingCount", { count: waiting })}</Badge>
              )}
              {!!relatedTask &&
                allTasks(board).some((x) => x.id === relatedTask) && (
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
                    onClick={() => state(r, false)}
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
                        onClick={() => state(r, !r.enabled)}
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
                      onClick={() => state(r, false, true)}
                    >
                      {t("archive")}
                    </Button>
                  </>
                )}
              </div>
            )}
          </article>
        );
      })}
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
                show(!!rules.find((r) => r.id === d.ruleId)?.archived);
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
      {editing && <RuleForm {...editing} close={() => edit(undefined)} />}
      {settings && <ChannelSettings close={() => manage(false)} />}
    </div>
  );
}
