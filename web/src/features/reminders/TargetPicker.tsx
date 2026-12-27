import { useProject } from "@/state/project";
import { Inbox, Webhook } from "lucide-react";
import { type Targets, type Channel } from "@/domain/reminders";
import { type Board } from "@/domain/board";
import { t } from "@/locales/strings";

export function defaults(board: Board, channels: Channel[]): Targets {
  const values: Targets = JSON.parse(board.defaults);
  const channelIds = values.channelIds.filter((id) =>
    channels.some((c) => id === c.id && c.enabled && c.allowed),
  );
  return { board: values.board || !channelIds.length, channelIds };
}
export function TargetPicker({
  value,
  set,
}: {
  value: Targets;
  set: (v: Targets) => void;
}) {
  const { channels, available } = useProject().notifications;
  const { channelIds: ids, board } = value;
  return (
    <div>
      <div className="row wrap targetList">
        <label>
          <Inbox />
          <input
            type="checkbox"
            checked={board}
            onChange={() => set({ board: !board, channelIds: ids })}
          />
          {t("inbox")}
        </label>
        {channels.map((c) => {
          const on = ids.includes(c.id),
            ok = c.enabled && c.allowed;
          return (
            <label key={c.id}>
              <Webhook />
              <input
                type="checkbox"
                checked={on}
                disabled={!on && !ok}
                onChange={() =>
                  set({
                    board,
                    channelIds: on
                      ? ids.filter((i) => i !== c.id)
                      : [...ids, c.id],
                  })
                }
              />
              <span>{c.name}</span>
              {!ok && " · " + t("off")}
            </label>
          );
        })}
      </div>
      {!available && <small>{t("noHooks")}</small>}
      {!board &&
        !channels.some((c) => ids.includes(c.id) && c.enabled && c.allowed) && (
          <div role="alert" className="notice">
            {t("noTarget")}
          </div>
        )}
    </div>
  );
}
