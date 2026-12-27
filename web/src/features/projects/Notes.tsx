import { useApp } from "@/state/store";
import { useProject } from "@/state/project";
import { useDraft } from "@/shared/editing/useDraft";
import { DraftBanner } from "@/shared/editing/DraftBanner";
import { useEffect, useState } from "react";
import { Choice } from "@/ui/choice";
import { Toggle } from "@/ui/toggle";
import { DateField } from "@/ui/calendar";
import {
  Plus,
  BookOpen,
  GitPullRequest,
  Link2,
  TriangleAlert,
  Wrench,
} from "lucide-react";
import { Button } from "@/ui/button";
import { Badge } from "@/ui/badge";
import { Input } from "@/ui/input";
import { MarkdownInput, Markdown } from "@/shared/markdown/markdown";
import { Actions, Field, ignore, Modal } from "@/shared/editing/fields";
import { type Board, allTasks } from "@/domain/board";
import { type Note } from "@/domain/projects";
import { go } from "@/state/navigation";
import { useDefaultAssignee } from "@/state/store";
import { call } from "@/state/mutations";
import { localDate } from "@/lib/dates";
import { t, stamp, dueDate } from "@/locales/strings";
import { Merge } from "@/shared/editing/Merge";
import { Reference } from "@/shared/markdown/Links";
import { same } from "@/shared/editing/changes";
import { useCreate } from "@/state/useCreate";

export function Notes({ board }: { board: Board }) {
  const [editor, edit] = useState<{ note?: Note; correction?: Note }>();
  const notes = useProject().notes;
  const focusId = useApp((s) => s.entryId);
  useEffect(() => {
    if (focusId)
      document
        .getElementById("entry-" + focusId)
        ?.scrollIntoView({ block: "center" });
  }, [focusId]);
  const active = board.status === "ACTIVE";
  const [history, show] = useState(() =>
    notes.some((n) => n.id === focusId && n.status === "DEPRECATED"),
  );
  const archived = notes.filter((n) => n.status === "DEPRECATED");
  const entries = notes.filter((n) => (n.status === "DEPRECATED") === history);
  function review(n: Note, status: "ACTIVE" | "DEPRECATED") {
    if (status === "DEPRECATED" && !confirm(t("confirmDeprecate"))) return;
    void call("review_knowledge", {
      projectId: board.id,
      knowledgeId: n.id,
      expectedRevision: n.revision,
      status,
    }).catch(ignore);
  }
  return (
    <div className="records">
      <div className="row wrap">
        <h2>{t("notes")}</h2>
        <span className="count">{entries.length}</span>
        <span className="grow" />
        {archived.length > 0 && (
          <div className="row">
            <Toggle label="noteHistory" checked={history} onChange={show} />
            <span className="count">{archived.length}</span>
          </div>
        )}
        {active && (
          <Button size="sm" onClick={() => edit({})}>
            <Plus />
            {t("newNote")}
          </Button>
        )}
      </div>
      {entries.map((n) => (
        <article
          className={"record" + (n.id === focusId ? " highlighted" : "")}
          key={n.id}
          id={"entry-" + n.id}
        >
          <div className="row wrap muted">
            {n.kind === "DECISION" ? <GitPullRequest /> : <BookOpen />}#{n.id} ·{" "}
            {t(n.kind)}
            <Badge variant="secondary">{t(n.status)}</Badge>
            <small>
              {n.progressDate ? dueDate(n.progressDate) : stamp(n.createdAt)}
            </small>
            {n.reviewDate && (
              <small>
                {t("reviewDate")} · {dueDate(n.reviewDate)}
              </small>
            )}
          </div>
          <h3>{n.title}</h3>
          {n.supersedes && (
            <details>
              <summary>{t("correctionOf", { id: n.supersedes })}</summary>
              <Markdown
                value={notes.find((i) => i.id === n.supersedes)?.content}
              />
            </details>
          )}
          <Markdown value={n.content} />
          {!!n.sourceTaskId && (
            <button
              className="link"
              onClick={() =>
                go({
                  projectId: board.id,
                  taskId: n.sourceTaskId,
                  view: "notes",
                })
              }
            >
              {t("source")} #{n.sourceTaskId}
            </button>
          )}
          <Reference value={n.sourceCommit} />
          {active && n.status !== "DEPRECATED" && (
            <div className="row wrap">
              {n.status === "DRAFT" ? (
                <>
                  <Button size="sm" onClick={() => review(n, "ACTIVE")}>
                    {t("publish")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => edit({ note: n })}
                  >
                    {t("edit")}
                  </Button>
                </>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => edit({ correction: n })}
                >
                  {t("correct")}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => review(n, "DEPRECATED")}
              >
                {t(n.status === "DRAFT" ? "discardDraft" : "deprecate")}
              </Button>
            </div>
          )}
        </article>
      ))}
      {!entries.length && <p className="muted">{t("none")}</p>}
      {editor && (
        <NoteForm
          board={board}
          {...editor}
          close={() => {
            edit(undefined);
            show(false);
          }}
        />
      )}
    </div>
  );
}
function progressTemplate(name = "") {
  return t("snapshot", { assignee: name && " · " + name });
}
function fields(n?: Note, snapshot = progressTemplate()) {
  const today = localDate().slice(0, 10);
  return {
    kind: n?.kind ?? "CONVENTION",
    title: n?.title ?? t("progressPrefix") + " · " + today,
    content: n?.content ?? snapshot,
    reviewDate: n?.reviewDate || "",
    progressDate: n?.progressDate || today,
    sourceTaskId: n?.sourceTaskId ?? null,
  };
}
function NoteForm({
  board,
  close,
  note,
  correction,
}: {
  board: Board;
  close: () => void;
  note?: Note;
  correction?: Note;
}) {
  const defaultAssignee = useDefaultAssignee();
  const snapshot = progressTemplate(defaultAssignee);
  const templates = [snapshot, progressTemplate(), t("decisionTemplate")];
  const [base, remember] = useState(note),
    [initial] = useState(() => fields(note || correction, snapshot)),
    [v, set] = useState(initial);
  const latest = useProject().notes.find((n) => n.id === note?.id);
  const stale = base && latest && latest.revision !== base.revision;
  const cloud = useDraft(
    "note:" + board.id + ":" + (note?.id ?? 0) + ":" + (correction?.id ?? 0),
    initial,
    v,
    set,
    base?.revision,
  );
  const create = useCreate();
  const [error, fail] = useState(false);
  const bind = (k: "title" | "content" | "progressDate" | "reviewDate") => ({
    value: v[k],
    onChange: (
      e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => {
      set({ ...v, [k]: e.target.value });
      fail(false);
    },
  });
  async function save() {
    if (stale) return;
    if (templates.includes(v.content.trim())) {
      fail(true);
      return;
    }
    await (base ? call : create)(
      base ? "update_draft" : "submit_knowledge_draft",
      {
        ...v,
        projectId: board.id,
        knowledgeId: base?.id,
        expectedRevision: base?.revision,
        supersedes: correction?.id ?? base?.supersedes,
      },
    );
    cloud.done();
    close();
  }
  return (
    <Modal
      icon={<BookOpen />}
      title={t(base ? "edit" : correction ? "correct" : "newNote")}
      close={close}
    >
      <form
        data-unsaved={!cloud.synced && !same(initial, v)}
        onSubmit={(e) => {
          e.preventDefault();
          void save().catch(ignore);
        }}
      >
        <DraftBanner {...cloud} />
        <Choice
          name="category"
          value={v.kind}
          options={(
            [
              ["CONVENTION", BookOpen],
              ["DECISION", GitPullRequest],
              ["PITFALL", TriangleAlert],
              ["TROUBLESHOOTING", Wrench],
            ] as const
          ).map(([k, Icon]) => ({ value: k, label: t(k), icon: <Icon /> }))}
          onChange={(next) => {
            const kind = next as Note["kind"];
            const template = !v.content || templates.includes(v.content);
            const auto = v.title === fields().title || !v.title;
            set({
              ...v,
              kind,
              title: auto
                ? kind === "CONVENTION"
                  ? fields().title
                  : ""
                : v.title,
              content: template
                ? kind === "CONVENTION"
                  ? snapshot
                  : kind === "DECISION"
                    ? t("decisionTemplate")
                    : ""
                : v.content,
            });
          }}
        />
        <Field label="title">
          <Input required maxLength={200} {...bind("title")} />
        </Field>
        <div className="pair">
          {v.kind === "CONVENTION" && (
            <DateField
              name="progressDate"
              required
              value={v.progressDate}
              onChange={(progressDate) => set({ ...v, progressDate })}
            />
          )}
          <DateField
            name="reviewDate"
            value={v.reviewDate}
            onChange={(reviewDate) => set({ ...v, reviewDate })}
          />
        </div>
        <Field label="content">
          <MarkdownInput rows={8} required {...bind("content")} />
        </Field>
        <Choice
          name="source"
          icon={<Link2 />}
          value={String(v.sourceTaskId || "")}
          search="taskLookup"
          onChange={(id) => set({ ...v, sourceTaskId: +id || null })}
          options={[
            { value: "", label: t("noSource") },
            ...allTasks(board).map((i) => ({
              value: String(i.id),
              label: "#" + i.id + " " + i.title,
            })),
          ]}
        />
        {error && (
          <p role="alert" className="notice">
            {t("emptyTemplate")}
          </p>
        )}
        {stale &&
          (latest.status === "DRAFT" ? (
            <Merge
              key={latest.revision}
              mine={v}
              base={fields(base)}
              latest={fields(latest)}
              apply={(x) => {
                set(x);
                remember(latest);
              }}
              labels={{ sourceTaskId: "source", kind: "category" }}
            />
          ) : (
            <div role="alert" className="notice">
              {t(latest.status)} · {t("conflict")}
            </div>
          ))}
        <Actions close={close} submit="draft" disabled={!!stale} />
      </form>
    </Modal>
  );
}
