import { useProject } from "@/state/project";
import { useDraft } from "@/shared/editing/useDraft";
import { DraftBanner } from "@/shared/editing/DraftBanner";
import { useState } from "react";
import { Choice } from "@/ui/choice";
import { DateField } from "@/ui/calendar";
import {
  BookOpen,
  GitPullRequest,
  Link2,
  TriangleAlert,
  Wrench,
} from "lucide-react";
import { Input } from "@/ui/input";
import { MarkdownInput } from "@/shared/markdown/markdown";
import { Actions, Field, ignore, Modal } from "@/shared/editing/fields";
import { type Board, allTasks } from "@/domain/board";
import { type Note } from "@/domain/projects";
import { useDefaultAssignee } from "@/state/store";
import { call } from "@/state/mutations";
import { localDate } from "@/lib/dates";
import { t } from "@/locales/strings";
import { Merge } from "@/shared/editing/Merge";
import { same } from "@/shared/editing/changes";
import { useCreate } from "@/state/useCreate";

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
export function NoteForm({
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
