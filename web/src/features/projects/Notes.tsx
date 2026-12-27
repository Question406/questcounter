import { NoteForm } from "./NoteForm";
import { useApp } from "@/state/store";
import { useProject } from "@/state/project";
import { useEffect, useState } from "react";
import { Toggle } from "@/ui/toggle";
import { Plus, BookOpen, GitPullRequest } from "lucide-react";
import { Button } from "@/ui/button";
import { Badge } from "@/ui/badge";
import { Markdown } from "@/shared/markdown/markdown";
import { ignore } from "@/shared/editing/fields";
import { type Board } from "@/domain/board";
import { type Note } from "@/domain/projects";
import { go } from "@/state/navigation";
import { call } from "@/state/mutations";
import { t, stamp, dueDate } from "@/locales/strings";
import { Reference } from "@/shared/markdown/Links";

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
