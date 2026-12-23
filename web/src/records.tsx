import { useState } from "react";
import {
  CalendarClock,
  Plus,
  Pencil,
  Bell,
  CheckCircle2,
  RotateCw,
  BookOpen,
  GitPullRequest,
} from "lucide-react";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Actions, Field, ignore, Modal } from "./forms";
import {
  type Rule,
  type Spec,
  type Board,
  stamp,
  allTasks,
  go,
  useApp,
  call,
  localDate,
} from "./store";
import { t } from "./strings";
export function Notes({ board }: { board: Board }) {
  const [add, setAdd] = useState(false);
  const notes = useApp((s) => s.data!.notes);
  return (
    <div className="records">
      <div className="row">
        <h2>{t("notes")}</h2>
        <span className="count">{notes.length}</span>
        <span className="grow" />
        <Button size="sm" onClick={() => setAdd(true)}>
          <Plus />
          {t("newNote")}
        </Button>
      </div>
      {notes.map((n) => (
        <article className="record" key={n.id}>
          <div className="row wrap muted">
            {n.kind === "DECISION" ? <GitPullRequest /> : <BookOpen />}
            {t(n.kind)}
            <Badge variant="secondary">{t(n.status)}</Badge>
            <small>{stamp(n.createdAt)}</small>
            <span className="grow" />
            {n.status === "DRAFT" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  void call("review_knowledge", {
                    projectId: board.id,
                    knowledgeId: n.id,
                    expectedRevision: n.revision,
                    status: "ACTIVE",
                  }).catch(ignore)
                }
              >
                {t("publish")}
              </Button>
            )}
          </div>
          <h3>{n.title}</h3>
          <pre>{n.content}</pre>
          {n.sourceTaskId && (
            <button
              className="link"
              onClick={() => go(board.id, n.sourceTaskId, "notes")}
            >
              {t("source")} #{n.sourceTaskId}
            </button>
          )}{" "}
          {n.sourceCommit}
        </article>
      ))}
      {!notes.length && <p className="muted">{t("none")}</p>}
      {add && <NoteForm board={board} close={() => setAdd(false)} />}
    </div>
  );
}
function NoteForm({ board, close }: { board: Board; close: () => void }) {
  const [kind, choose] = useState("CONVENTION");
  const first = "项目进展 · " + localDate().slice(0, 10);
  const [title, setTitle] = useState(first),
    [content, setContent] = useState(t("snapshot")),
    [source, setSource] = useState("");
  return (
    <Modal title={t("newNote")} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void call("submit_knowledge_draft", {
            projectId: board.id,
            kind,
            title,
            content,
            sourceTaskId: source ? +source : null,
          })
            .then(close)
            .catch(ignore);
        }}
      >
        <Field label="category">
          <select
            value={kind}
            onChange={(e) => {
              const v = e.target.value;
              choose(v);
              if (title === first || !title)
                setTitle(v === "CONVENTION" ? first : "");
              if ([t("snapshot"), t("decisionTemplate"), ""].includes(content))
                setContent(
                  v === "CONVENTION"
                    ? t("snapshot")
                    : v === "DECISION"
                      ? t("decisionTemplate")
                      : "",
                );
            }}
          >
            {["CONVENTION", "DECISION", "PITFALL", "TROUBLESHOOTING"].map(
              (v) => (
                <option key={v} value={v}>
                  {t(v)}
                </option>
              ),
            )}
          </select>
        </Field>
        <Field label="title">
          <Input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
        <Field label="content">
          <Textarea
            rows={10}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
        </Field>
        <Field label="source">
          <select value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">—</option>
            {allTasks(board).map((i) => (
              <option key={i.id} value={i.id}>
                #{i.id} {i.title}
              </option>
            ))}
          </select>
        </Field>
        <Actions close={close} submit="draft" />
      </form>
    </Modal>
  );
}
function RuleForm({ rule, close }: { rule?: Rule; close: () => void }) {
  const { pid, data } = useApp();
  const [version, setVersion] = useState(rule?.version);
  const [enabled, toggle] = useState(rule ? !!rule.enabled : true);
  const [s, change] = useState<Spec>(
    rule?.spec || {
      title: "",
      firstAt: localDate(new Date(Date.now() + 3600000)),
      frequency: "once",
      interval: 1,
      weekdays: [1],
      localTime: "09:00",
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      board: true,
      webhooks: [],
    },
  );
  const latest = data?.reminders.rules.find((r) => r.id === rule?.id);
  const [hooks, setHooks] = useState((s.webhooks || []).join("\n"));
  const update = (p: Partial<Spec>) => change({ ...s, ...p });
  const bind = (k: keyof Spec) => ({
    value: String(s[k]),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      update({
        [k]: e.target.value,
        ...(k === "frequency" && e.target.value === "days" && !s.interval
          ? { interval: 1 }
          : {}),
      }),
  });
  const stale = rule && latest && version !== latest.version;
  return (
    <Modal title={t(rule ? "editRule" : "addRule")} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void call("save_rule", {
            projectId: pid,
            ruleId: rule?.id,
            version,
            enabled,
            rule: {
              ...s,
              webhooks: hooks
                .split("\n")
                .map((h) => h.trim())
                .filter(Boolean),
            },
          })
            .then(close)
            .catch(ignore);
        }}
      >
        <Field label="title">
          <Input required maxLength={200} {...bind("title")} />
        </Field>
        <Field label="first">
          <Input required type="datetime-local" {...bind("firstAt")} />
        </Field>
        <Field label="timezone">
          <Input required list="zones" {...bind("timezone")} />
        </Field>
        <datalist id="zones">
          {Intl.supportedValuesOf("timeZone").map((z) => (
            <option key={z}>{z}</option>
          ))}
        </datalist>
        <div className="pair">
          <Field label="frequency">
            <select {...bind("frequency")}>
              {["once", "days", "weekly"].map((k) => (
                <option value={k} key={k}>
                  {t(k)}
                </option>
              ))}
            </select>
          </Field>
          {s.frequency !== "once" && (
            <Field label="local">
              <Input type="time" required {...bind("localTime")} />
            </Field>
          )}
        </div>
        {s.frequency === "days" && (
          <Field label="interval">
            <Input
              required
              type="number"
              min="1"
              max="3650"
              value={s.interval || ""}
              onChange={(e) => update({ interval: +e.target.value })}
            />
          </Field>
        )}
        {s.frequency === "weekly" && (
          <div className="row wrap">
            {t("weekday")
              .split(" ")
              .map((d, i) => (
                <Button
                  type="button"
                  key={i}
                  size="sm"
                  aria-pressed={s.weekdays.includes(i)}
                  variant={s.weekdays.includes(i) ? "default" : "outline"}
                  onClick={() =>
                    update({
                      weekdays: s.weekdays.includes(i)
                        ? s.weekdays.filter((v) => v !== i)
                        : [...s.weekdays, i].sort(),
                    })
                  }
                >
                  {d}
                </Button>
              ))}
          </div>
        )}
        <Field label="webhooks">
          <Textarea
            placeholder="https://…"
            rows={2}
            value={hooks}
            onChange={(e) => setHooks(e.target.value)}
          />
        </Field>
        <div className="row wrap">
          <label className="row">
            <input
              type="checkbox"
              checked={s.board}
              onChange={(e) => update({ board: e.target.checked })}
            />
            {t("inbox")}
          </label>
          <label className="row">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => toggle(e.target.checked)}
            />
            {t("enabled")}
          </label>
        </div>
        {stale && (
          <div className="notice">
            {t("conflict")}
            <pre>{JSON.stringify(latest.spec, null, 2)}</pre>
            <Button type="button" onClick={() => setVersion(latest.version)}>
              {t("useDraft")}
            </Button>
          </div>
        )}
        <Actions close={close} disabled={!!stale} />
      </form>
    </Modal>
  );
}
export function Reminders() {
  const { rules, deliveries } = useApp((s) => s.data!.reminders);
  const [editing, edit] = useState<Rule | "new">();
  return (
    <div className="records">
      <div className="row">
        <h2>{t("rules")}</h2>
        <span className="count">{rules.length}</span>
        <span className="grow" />
        <Button size="sm" onClick={() => edit("new")}>
          <Plus />
          {t("addRule")}
        </Button>
      </div>
      {!rules.length && <p className="muted">{t("none")}</p>}
      {rules.map((r) => {
        const s = r.spec;
        return (
          <article key={r.id} className="record">
            <div className="row">
              <CalendarClock />
              <b>{s.title}</b>
              <Badge variant="secondary">
                {r.enabled ? t("enabled") : t("off")}
              </Badge>
              <span className="grow" />
              <Button variant="ghost" size="sm" onClick={() => edit(r)}>
                <Pencil />
                {t("edit")}
              </Button>
            </div>
            <p>
              {t(s.frequency).replace("N", String(s.interval))}{" "}
              {s.frequency === "weekly" &&
                s.weekdays
                  .map((i) => t("weekday").split(" ")[i])
                  .join(", ")}{" "}
              {s.frequency !== "once" && s.localTime} · {s.timezone}
            </p>
            <p className="muted">
              {t("next")} ·{" "}
              {r.enabled
                ? r.nextAt
                  ? new Date(r.nextAt * 1000).toLocaleString(undefined, {
                      timeZone: s.timezone,
                    }) +
                    " " +
                    s.timezone
                  : t("done")
                : t("off")}
            </p>
            <div className="row wrap">
              {s.board && (
                <Badge variant="outline">
                  <Bell />
                  {t("inbox")}
                </Badge>
              )}
              {s.webhooks?.map((h) => (
                <Badge key={h} variant="outline">
                  {h}
                </Badge>
              ))}
            </div>
          </article>
        );
      })}
      <h2>{t("results")}</h2>
      {!deliveries.length && <p className="muted">{t("none")}</p>}
      {deliveries.map((d) => (
        <div className="log" key={d.id}>
          <div className="row wrap">
            {d.status === "sent" ? (
              <CheckCircle2 className="DONE" />
            ) : (
              <RotateCw className="BLOCKED" />
            )}
            <b>{d.title}</b>
            {d.target === "board" ? t("inbox") : d.target}
            <span className="grow" />
            {t(d.status)} · {d.lastResult}
          </div>
          <small>
            {stamp(d.due)} · {d.eventId} · {t("attempts")} {d.attempts}{" "}
            {d.retryAt && t("retry") + " " + stamp(d.retryAt)}
          </small>
        </div>
      ))}
      {editing && (
        <RuleForm
          close={() => edit(undefined)}
          rule={editing === "new" ? undefined : editing}
        />
      )}
    </div>
  );
}
