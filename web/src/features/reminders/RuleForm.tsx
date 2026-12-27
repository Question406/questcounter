import { useProject } from "@/state/project";
import { useDraft } from "@/shared/editing/useDraft";
import { DraftBanner } from "@/shared/editing/DraftBanner";
import { useState } from "react";
import { Bell, Send, Settings2 } from "lucide-react";
import { Picker, Property } from "@/ui/property";
import { Input } from "@/ui/input";
import { Toggle } from "@/ui/toggle";
import { Actions, Modal } from "@/shared/editing/fields";
import { type Rule, type Spec } from "@/domain/reminders";
import { type Task } from "@/domain/tasks";
import { allTasks } from "@/domain/board";

import { call } from "@/state/mutations";
import { t, weekdays, errorText } from "@/locales/strings";
import { Merge } from "@/shared/editing/Merge";
import { same } from "@/shared/editing/changes";
import { useCreate } from "@/state/useCreate";
import { initialSchedule, wallTime } from "./timeZones";
import { Schedule } from "./Schedule";
import { plus } from "@/lib/dates";
import { ChannelSettings } from "./ChannelSettings";
import { TargetPicker, defaults } from "./TargetPicker";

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
  } = useProject();
  const [base, setBase] = useState(rule);
  const [initial] = useState(() =>
    rule
      ? values(rule)
      : copy
        ? values(copy)
        : {
            ...initialSchedule(),
            ...defaults(board, channels),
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
      board.id +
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
  const linked = allTasks(board).find((t) => t.id === draft.taskId);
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
        projectId: board.id,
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
        <DraftBanner {...cloud} />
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
