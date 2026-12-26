import { useDraft } from "@/shared/editing/drafts";
import { useState, useEffect } from "react";
import { startReminder, useLauncher } from "@/state/launcher";
import {
  CalendarClock,
  Bell,
  Send,
  ListFilter,
  Plus,
  CheckCircle2,
  RotateCw,
  Settings2,
} from "lucide-react";
import { Picker, Property } from "@/ui/property";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Choice, Toggle } from "@/ui/choices";
import { Actions, ignore, Modal } from "@/shared/editing/fields";
import { type Rule, type Spec, type Task, allTasks } from "@/state/model";
import { go } from "@/state/navigation";
import { useApp } from "@/state/store";
import { call } from "@/state/mutations";
import {
  t,
  deliveryResult,
  stamp,
  weekdays,
  errorText,
} from "@/locales/strings";
import { Merge, same, useCreate } from "@/shared/editing/editor";
import { initialSchedule, Schedule, wallTime } from "./schedule";
import { plus } from "@/lib/dates";
import { ChannelSettings, TargetPicker, defaults } from "./channels";

function values(rule: Rule) {
  const s = rule.spec;
  return {
    ...s,
    align: !!s.align,
    channelIds: s.channelIds ?? [],
    weekdays: s.weekdays ?? [],
    enabled: !!rule.enabled,
  };
}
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
export function RuleForm({
  rule,
  copy,
  task,
  close,
}: {
  rule?: Rule;
  copy?: Rule;
  task?: Task;
  close: () => void;
}) {
  const {
    board,
    notifications: { channels },
    reminders,
  } = useApp((s) => s.data!);
  const [base, setBase] = useState(rule);
  const [initial] = useState(() =>
    rule
      ? values(rule)
      : copy
        ? values(copy)
        : {
            ...initialSchedule(),
            ...defaults(board!, channels),
            title: task?.title ?? "",
            enabled: true,
            ...(task
              ? { taskId: task.id, beforeDays: 1, localTime: "09:00" }
              : {}),
          },
  );
  const create = useCreate();
  const [draft, set] = useState<Spec & { enabled: boolean }>(initial);
  const cloud = useDraft(
    "reminder:" +
      board!.id +
      ":" +
      (rule?.id ?? 0) +
      ":" +
      (copy?.id ?? 0) +
      ":" +
      (task?.id ?? 0),
    initial,
    draft,
    set,
    base?.version,
  );
  const latest = reminders.rules.find((r) => r.id === base?.id);
  const linked = allTasks(board!).find((t) => t.id === draft.taskId);
  const missing = !!draft.taskId && (!linked?.due || linked.status === "DONE");
  const s = { ...draft };
  if (linked?.due)
    s.firstAt = plus(linked.due, -(s.beforeDays ?? 0)) + "T" + s.localTime;
  const [settings, manage] = useState(false),
    [error, fail] = useState(""),
    [valid, validate] = useState(false);
  const stale = base && latest && base.version !== latest.version;
  const { enabled, ...spec } = s;
  const targets =
    s.board ||
    channels.some((c) => s.channelIds.includes(c.id) && c.enabled && c.allowed);
  const recipients = [
    ...(s.board ? [t("inbox")] : []),
    ...channels
      .filter((c) => s.channelIds.includes(c.id))
      .map((c) => c.name + (!c.enabled || !c.allowed ? " · " + t("off") : "")),
  ];
  const changed =
    base &&
    !same(
      [
        s.firstAt,
        s.localTime,
        s.timezone,
        s.frequency,
        s.interval,
        s.weekdays,
        s.align,
      ],
      [
        base.spec.firstAt,
        base.spec.localTime,
        base.spec.timezone,
        base.spec.frequency,
        base.spec.interval,
        base.spec.weekdays,
        !!base.spec.align,
      ],
    );
  const past =
    !base &&
    !linked &&
    s.frequency === "once" &&
    !!s.firstAt &&
    s.firstAt < wallTime(new Date(), s.timezone);
  async function save() {
    if (!targets || stale || missing) return;
    if (!valid && !past && (!base || changed)) return;
    if (past) {
      if (
        !confirm(
          t("oneOffNow") + "\n" + s.title + " · " + recipients.join(", "),
        )
      )
        return;
      spec.align = false;
    }
    try {
      await (base ? call : create)("save_rule", {
        projectId: board!.id,
        ruleId: base?.id,
        version: base?.version,
        taskVersion: linked?.version,
        futureOnly: !past,
        enabled,
        rule: spec,
      });
      cloud.done();
      close();
    } catch (e) {
      fail(errorText((e as Error).message));
    }
  }
  return (
    <Modal
      icon={<Bell />}
      title={t(base ? "editRule" : "addRule")}
      close={close}
    >
      <form
        className="ruleForm"
        data-unsaved={!cloud.synced && !same(draft, initial)}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {cloud.banner}
        <Input
          aria-label={t("title")}
          className="editorTitle"
          placeholder={t("reminderTitle")}
          autoFocus
          required
          maxLength={200}
          value={s.title}
          onChange={(e) => set({ ...s, title: e.target.value })}
        />
        {missing ? (
          <div role="alert">{t("missingDue")}</div>
        ) : (
          <Schedule
            spec={s}
            relative={linked?.due}
            change={(v) => set({ ...s, ...v })}
            valid={validate}
          >
            <Picker
              label="notifyVia"
              description={recipients.join(", ") || t("noSelection")}
              panel="targetPanel"
              trigger={
                <Property
                  name="notifyVia"
                  icon={<Send />}
                  detail={
                    recipients.length > 1
                      ? "+" + (recipients.length - 1)
                      : undefined
                  }
                >
                  {recipients[0] ?? t("noSelection")}
                </Property>
              }
            >
              {(dismiss) => (
                <>
                  <TargetPicker value={s} set={(v) => set({ ...s, ...v })} />
                  <button
                    type="button"
                    className="pickItem"
                    onClick={() => {
                      dismiss();
                      manage(true);
                    }}
                  >
                    <Settings2 />
                    {t("channelSettings")}
                  </button>
                </>
              )}
            </Picker>
            {!targets && <small role="alert">{t("noTarget")}</small>}
          </Schedule>
        )}
        {changed && <small>{t("scheduleCaution")}</small>}
        {stale && (
          <Merge
            key={latest.version}
            base={values(base)}
            mine={{ ...draft, align: !!draft.align }}
            latest={values(latest)}
            labels={{
              firstAt: "first",
              localTime: "pickTime",
              weekdays: "weekly",
              board: "inbox",
              channelIds: "channels",
              align: "timing",
              taskId: "task",
            }}
            format={(k, v) =>
              k === "channelIds"
                ? v.channelIds
                    .map((id) => channels.find((c) => c.id === id)?.name)
                    .join(", ")
                : k === "weekdays"
                  ? v.weekdays.map((i) => weekdays()[i]).join(", ")
                  : undefined
            }
            apply={(v) => {
              setBase(latest);
              set(v);
            }}
          />
        )}
        {error && (
          <div role="alert" className="notice">
            {error}
          </div>
        )}
        <div className="row stickySave">
          <Toggle
            label="enabled"
            checked={s.enabled}
            onChange={(enabled) => set({ ...s, enabled })}
          />
          <span className="grow" />
          <Actions
            close={close}
            disabled={
              !!stale ||
              !s.title.trim() ||
              !targets ||
              missing ||
              (!valid && !past && (!base || !!changed))
            }
          />
        </div>
      </form>
      {settings && (
        <ChannelSettings
          onSaved={(v) => {
            if (!base && !copy) set({ ...draft, ...v });
          }}
          close={() => manage(false)}
        />
      )}
    </Modal>
  );
}
export function Reminders() {
  const {
    board,
    reminders: { rules, deliveries },
    notifications: { channels },
  } = useApp((s) => s.data!);
  const [editing, edit] = useState<{ rule?: Rule; copy?: Rule }>();
  const [settings, manage] = useState(false),
    [archive, show] = useState(
      () =>
        !!rules.find(
          (r) =>
            r.id === Number(new URLSearchParams(location.search).get("rule")),
        )?.archived,
    ),
    [failed, only] = useState(false);
  const [filter, select] = useState(
    () => Number(new URLSearchParams(location.search).get("rule")) || 0,
  );
  const active = board?.status === "ACTIVE";
  const launch = useLauncher((s) => s.reminder);
  useEffect(() => {
    if (launch && launch === board?.id) {
      startReminder(0);
      if (active) edit({});
    }
  }, [launch, board?.id, active]);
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
      projectId: board!.id,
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
                allTasks(board!).some((x) => x.id === relatedTask) && (
                  <button
                    className="link"
                    onClick={() => go(board!.id, relatedTask, "reminders")}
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
                  go(board!.id, d.taskId, "reminders");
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
              {["retry", "cancel"].map((status) => (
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
                      projectId: board!.id,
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
