import { useState } from "react";
import { Plus, BookOpen, GitPullRequest } from "lucide-react";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Actions, Field, ignore, Modal } from "./forms";
import { type Board, allTasks, go, useApp, call, localDate } from "./store";
import { t, stamp } from "./strings";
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
  const first = t("progressPrefix") + " · " + localDate().slice(0, 10);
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
            {(
              ["CONVENTION", "DECISION", "PITFALL", "TROUBLESHOOTING"] as const
            ).map((v) => (
              <option key={v} value={v}>
                {t(v)}
              </option>
            ))}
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
