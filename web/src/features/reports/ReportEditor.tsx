import { useState } from "react";
import { NotebookPen } from "lucide-react";
import { toast } from "sonner";

import { t } from "@/locales/strings";
import { DraftBanner } from "@/shared/editing/DraftBanner";
import { Modal, Actions } from "@/shared/editing/fields";
import { Merge } from "@/shared/editing/Merge";
import { useDraft } from "@/shared/editing/useDraft";
import { MarkdownInput } from "@/shared/markdown/markdown";
import { call, alreadyReported } from "@/state/mutations";

import type { Draft } from "./ReportContent";

export type ReportVersion = {
  endDay: string;
  version: number;
  content: string;
  generated: boolean;
};
export function ReportEditor({
  seed,
  scope,
  latest,
  close,
}: {
  seed: ReportVersion;
  scope: number;
  latest?: Draft;
  close: (saved?: number) => void;
}) {
  const [base, change] = useState(seed),
    [content, edit] = useState(seed.content);
  const conflict = (latest?.version ?? 0) !== base.version;
  const cloud = useDraft(
    "weekly:" + scope + ":" + seed.endDay,
    { content: base.content },
    { content },
    (v) => edit(v.content),
    base.version,
  );
  const save = () =>
    void call("save_weekly", {
      projectId: scope,
      progressDate: seed.endDay,
      content,
      expectedVersion: base.version,
    })
      .then((r) => {
        toast.success(t("saved"));
        cloud.done();
        close(r.id);
      })
      .catch(alreadyReported);
  return (
    <Modal
      title={t("reportEditor")}
      icon={<NotebookPen />}
      close={() => close()}
    >
      <form
        data-unsaved={!cloud.synced && content !== seed.content}
        className="labForm weeklyEditor"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <DraftBanner {...cloud} />
        <MarkdownInput
          autoFocus
          required
          aria-label={t("reportContent")}
          value={content}
          maxLength={160000}
          onChange={(e) => edit(e.target.value)}
        />
        {conflict && latest ? (
          <Merge
            base={{ content: base.content }}
            mine={{ content }}
            latest={{ content: latest.content }}
            labels={{ content: "reportContent" }}
            apply={(v) => {
              change({
                ...base,
                version: latest.version,
                content: latest.content,
              });
              edit(v.content);
            }}
          />
        ) : (
          <p className="labHint">
            {t(
              base.version && seed.generated
                ? "reportOverwrite"
                : "reportEvidence",
            )}
          </p>
        )}
        <Actions
          close={() => close()}
          disabled={
            conflict ||
            !content.trim() ||
            (!!latest && content.trim() === latest.content)
          }
          submit="draft"
        />
      </form>
    </Modal>
  );
}
