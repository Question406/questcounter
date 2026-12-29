import { useState } from "react";
import { Bell, Folder, Plus, X, CornerDownLeft } from "lucide-react";
import { toast } from "sonner";

import { localDate, plus } from "@/lib/dates";
import { t } from "@/locales/strings";
import { DraftBanner } from "@/shared/editing/DraftBanner";
import { Modal, Actions } from "@/shared/editing/fields";
import { useDraft } from "@/shared/editing/useDraft";
import { capture } from "@/state/launcher";
import { alreadyReported } from "@/state/mutations";
import { go } from "@/state/navigation";
import { useApp, useActiveProjects } from "@/state/store";
import { useFormCommand } from "@/state/useFormCommand";
import { Button } from "@/ui/button";
import { DateField } from "@/ui/calendar";
import { Choice } from "@/ui/choice";
import { TimeField } from "@/ui/time";
import { Toggle } from "@/ui/toggle";

import { parseCapture } from "./capture";

import "./quickAdd.css";

export default function QuickAdd({
  seed,
  createProject,
}: {
  seed: string;
  createProject: () => void;
}) {
  const projectId = useApp((s) => s.projectId);
  const view = useApp((s) => s.view);
  const planDay = useApp((s) => s.planDay);
  const pending = useApp((s) => s.pending);
  const projects = useActiveProjects();
  const [raw, write] = useState(seed);
  const [now, reset] = useState(() => new Date());
  const [chosen, select] = useState<number>();
  const [edited, rename] = useState<string>();
  const [planEnd, endOn] = useState("");
  const [due, dueOn] = useState("");
  const [date, choose] = useState<string>();
  const [alarm, toggle] = useState<boolean>();
  const [time, setTime] = useState<string>();
  const [manual, force] = useState(false);
  const submit = useFormCommand();
  const today = localDate(now).slice(0, 10);
  const parsed = manual
    ? { title: raw.trim(), projectId: 0, day: "", time: "", invalid: false }
    : parseCapture(raw, projects, now);
  const filterIds = (sessionStorage.getItem("calendar-project") || "")
    .split(",")
    .map(Number)
    .filter((id) => projects.some((p) => p.id === id));
  const scope =
    view === "calendar"
      ? filterIds.length === 1
        ? filterIds[0]
        : 0
      : projectId;
  const owner =
    chosen ??
    (parsed.projectId ||
      projects.find((p) => p.id === scope)?.id ||
      (projects.length === 1 ? (projects[0]?.id ?? 0) : 0));
  const active = projects.some((p) => p.id === owner);
  const title = edited ?? parsed.title;
  const day =
    date ??
    (parsed.day ||
      (view === "today" || view === "calendar" ? planDay || today : ""));
  const notify = alarm ?? !!parsed.time;
  const at = time ?? (parsed.time || "09:00");
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const firstAt = notify && day ? day + "T" + at : "";
  const past = !!firstAt && new Date(firstAt).getTime() <= Date.now();
  const cloud = useDraft(
    "capture:" + (projects.some((p) => p.id === scope) ? scope : 0),
    {
      raw: seed,
      chosen: undefined as number | undefined,
      edited: undefined as string | undefined,
      date: undefined as string | undefined,
      planEnd: "",
      due: "",
      alarm: undefined as boolean | undefined,
      time: undefined as string | undefined,
      manual: false,
    },
    {
      raw,
      chosen,
      edited,
      date: raw && view === "calendar" ? day : date,
      planEnd,
      due,
      alarm,
      time,
      manual,
    },
    (v) => {
      write(v.raw);
      select(v.chosen);
      rename(v.edited);
      choose(v.date);
      endOn(v.planEnd);
      dueOn(v.due);
      toggle(v.alarm);
      setTime(v.time);
      force(v.manual);
    },
    0,
    { planEnd: "", due: "" },
  );
  const disabled =
    pending ||
    !active ||
    !title.trim() ||
    title.length > 200 ||
    parsed.invalid ||
    (!!planEnd && (!day || planEnd < day)) ||
    (notify && (!day || past));
  const close = () => capture(undefined);
  function update(value: string) {
    write(value);
    reset(new Date());
    rename(undefined);
    force(false);
    if (!value) {
      choose(undefined);
      endOn("");
      dueOn("");
      setTime(undefined);
      toggle(undefined);
      select(undefined);
    }
  }
  function remind(on: boolean) {
    toggle(on);
    if (on && !day) choose(at > localDate().slice(11) ? today : plus(today, 1));
  }
  async function save() {
    if (disabled) return;
    const out = await submit("quick_add", {
      projectId: owner,
      title: title.trim(),
      planDate: day,
      ...(planEnd ? { planEnd } : {}),
      ...(due ? { due } : {}),
      ...(notify ? { firstAt, timezone: zone } : {}),
    });
    cloud.done();
    close();
    toast.success(t("saved"), {
      description: title,
      action: {
        label: t("viewTask"),
        onClick: () => go({ projectId: owner, taskId: out.id }),
      },
    });
  }
  return (
    <Modal title={t("quickAdd")} icon={<Plus />} close={close}>
      {!projects.length ? (
        <>
          <p className="muted">{t("captureNoProject")}</p>
          <Button
            onClick={() => {
              close();
              createProject();
            }}
          >
            {t("newProject")}
          </Button>
        </>
      ) : (
        <form
          className="captureForm"
          data-unsaved={!cloud.synced && !!raw.trim()}
          onSubmit={(e) => {
            e.preventDefault();
            void save().catch(alreadyReported);
          }}
        >
          <DraftBanner {...cloud} />
          <div className="captureEntry">
            <input
              autoFocus
              maxLength={420}
              value={raw}
              aria-label={t("capturePrompt")}
              placeholder={t("captureExample")}
              onChange={(e) => update(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.nativeEvent.isComposing)
                  e.preventDefault();
              }}
            />
            {raw && (
              <button
                type="button"
                aria-label={t("captureClear")}
                onClick={() => update("")}
              >
                <X />
              </button>
            )}
          </div>
          {!raw && <small className="captureHelp">{t("captureHint")}</small>}
          {raw && (
            <label className="captureResult">
              <CornerDownLeft />
              <span>{t("capturePreview")}</span>
              <input
                aria-label={t("capturePreview")}
                value={title}
                maxLength={200}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
          )}
          {parsed.invalid && (
            <div className="captureWarning" role="alert">
              {t("captureBad")}{" "}
              <button
                type="button"
                className="link"
                onClick={() => {
                  force(true);
                  rename(undefined);
                }}
              >
                {t("captureLiteral")}
              </button>
            </div>
          )}
          <div className="properties">
            <Choice
              property
              name="captureProject"
              icon={<Folder />}
              options={[
                { value: "0", label: t("capturePick") },
                ...projects.map((p) => ({
                  value: String(p.id),
                  label: p.name,
                })),
              ]}
              value={String(active ? owner : 0)}
              search="searchProject"
              onChange={(v) => select(Number(v))}
            />
            <DateField
              property
              name="planOn"
              value={day}
              onChange={(d) => {
                choose(d);
                if (!d) toggle(false);
                if (!d || d > planEnd) endOn("");
              }}
            />
            {(view === "calendar" || !!planEnd || !!due) && (
              <>
                {(day || planEnd) && (
                  <DateField
                    property
                    name="calEnd"
                    value={planEnd || day}
                    onChange={endOn}
                  />
                )}
                <DateField property name="due" value={due} onChange={dueOn} />
                {planEnd && (!day || planEnd < day) && (
                  <p role="alert" className="captureWarning">
                    {t("calBadRange")}
                  </p>
                )}
              </>
            )}
            <Toggle
              icon={<Bell />}
              label="captureAlarm"
              checked={notify}
              onChange={remind}
            />
            {notify && (
              <TimeField name="captureAt" value={at} onChange={setTime} />
            )}
          </div>
          {notify && (
            <small className={"captureHelp" + (past ? " captureWarning" : "")}>
              {past ? t("past") + " · " : ""}
              {zone}
            </small>
          )}
          <Actions close={close} disabled={disabled} submit="captureCreate" />
        </form>
      )}
    </Modal>
  );
}
