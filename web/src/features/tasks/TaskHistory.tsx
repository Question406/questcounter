import type { Detail } from "@/domain/tasks";
import { Links, Reference } from "@/shared/markdown/Links";
import { History, ShieldCheck, TriangleAlert } from "lucide-react";
import { Markdown } from "@/shared/markdown/markdown";
import { type Log } from "@/domain/tasks";
import { t, stamp, dueDate, historyNote } from "@/locales/strings";

export function TaskHistory({ detail }: { detail?: Detail }) {
  return (
    <>
      {!!detail?.blocks.length && (
        <>
          <h3>
            <TriangleAlert />
            {t("blockLog")}
          </h3>
          {detail.blocks.map((b) => (
            <article key={b.id}>
              <small>{stamp(b.blockedAt)}</small>
              <Markdown value={b.detail} />
              {b.reviewDate && (
                <div>
                  {t("reviewDate")} · {dueDate(b.reviewDate)}
                </div>
              )}
              {b.blocking.map((x) => " #" + x.blockingTaskId)}
            </article>
          ))}
        </>
      )}
      <h3>
        <ShieldCheck />
        {t("proof")}
      </h3>
      {detail?.evidence.length ? (
        detail.evidence.map((e) => (
          <article key={e.id}>
            <small>
              {t(e.stage === "implementation" ? "checkpoint" : "finish")} ·{" "}
              {stamp(e.completedAt)}
            </small>
            <Markdown value={e.summary} />
            {e.verificationResults.map((v, i) => (
              <p key={i}>
                {t(v.result)} · {v.name} {v.detail}
              </p>
            ))}
            <pre>
              <Links value={e.changedFiles} />
            </pre>
            <Reference value={e.commitRef} />
          </article>
        ))
      ) : (
        <p className="muted">—</p>
      )}
      {detail?.acceptance.map((e) => (
        <pre key={e.id}>{e.payload}</pre>
      ))}
      <QuestLog entries={detail?.history ?? []} />
    </>
  );
}
function QuestLog({ entries }: { entries: Log[] }) {
  return (
    <>
      <h3>
        <History />
        {t("history")}
      </h3>
      <div>
        {entries
          .slice()
          .reverse()
          .map((h) => (
            <div className="history" key={h.id}>
              <div className="row wrap">
                <b>
                  {h.fromStatus && h.fromStatus !== h.toStatus
                    ? t(h.fromStatus) + " → "
                    : ""}
                  {t(h.toStatus)}
                </b>
                <small>{stamp(h.createdAt)}</small>
              </div>
              <pre>{historyNote(h.note)}</pre>
            </div>
          ))}
      </div>
    </>
  );
}
