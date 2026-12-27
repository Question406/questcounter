import { CloudCheck, CloudOff, Trash2, Cloud } from "lucide-react";

import { stamp, t } from "@/locales/strings";

import type { DraftControls } from "./useDraft";

import "./drafts.css";

export function DraftBanner({
  remote,
  stale,
  locked,
  body,
  synced,
  failure,
  put,
  resume,
  retry,
  reset,
}: DraftControls) {
  if (failure)
    return (
      <div className="cloudLine">
        <CloudOff />
        {t("draftError")}
        <button
          type="button"
          onClick={() => {
            retry();
          }}
        >
          {t("retryNow")}
        </button>
      </div>
    );
  if (!remote) return null;
  if (locked)
    return (
      <div className="cloudLine" role="status">
        <Cloud />
        <span>
          {t(
            !remote.content
              ? "draftGone"
              : body
                ? "draftRemote"
                : "draftAvailable",
          )}{" "}
          {remote.updatedAt && stamp(remote.updatedAt)}
        </span>
        {remote.content && (
          <button type="button" onClick={resume}>
            {t("draftResume")}
          </button>
        )}
        {body ? (
          <button
            type="button"
            onClick={() => {
              if (confirm(t("draftReplace"))) put(body, remote.version);
            }}
          >
            {t("draftMine")}
          </button>
        ) : (
          <button
            type="button"
            aria-label={t("draftRemove")}
            onClick={() => {
              if (confirm(t("draftDeleting"))) put("", remote.version);
            }}
          >
            <Trash2 />
          </button>
        )}
      </div>
    );
  return synced ? (
    <div className="cloudLine synced" role="status">
      <CloudCheck />
      <span>{t(stale ? "draftNewer" : "draftCloud")}</span>
      <button
        type="button"
        aria-label={t("draftRemove")}
        onClick={() => {
          if (confirm(t("draftDeleting"))) {
            reset();
            put("", remote.version);
          }
        }}
      >
        <Trash2 />
      </button>
    </div>
  ) : null;
}
