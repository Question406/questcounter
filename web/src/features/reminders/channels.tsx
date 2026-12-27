import { useProject } from "@/state/project";
import { Inbox, Webhook } from "lucide-react";
import { Toggle } from "@/ui/toggle";
import { useState } from "react";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Actions, Modal, Field, ignore } from "@/shared/editing/fields";
import { call } from "@/state/mutations";

import { type Targets, type Channel } from "@/domain/reminders";
import { type Board } from "@/domain/board";
import { t, errorText } from "@/locales/strings";
import { same } from "@/shared/editing/changes";
import { toast } from "sonner";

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
function EditChannel({
  channel,
  close,
}: {
  channel?: Channel;
  close: () => void;
}) {
  const [name, setName] = useState(channel?.name ?? ""),
    [url, setUrl] = useState(""),
    [enabled, toggle] = useState(channel ? !!channel.enabled : true),
    [error, fail] = useState("");
  const changed =
    !!url ||
    name !== (channel?.name || "") ||
    enabled !== !!(channel?.enabled ?? true);
  async function submit() {
    if (
      channel &&
      (url || !enabled) &&
      (channel.uses.length || channel.defaults.length) &&
      !confirm(t("rotate"))
    )
      return;
    try {
      await call("save_channel", {
        name,
        url,
        enabled,
        channelId: channel?.id,
        version: channel?.version,
      });
      close();
    } catch (e) {
      fail(errorText((e as Error).message));
    }
  }
  return (
    <Modal title={t(channel ? "edit" : "addChannel")} close={close}>
      <form
        data-unsaved={changed}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="channelName">
          <Input
            maxLength={80}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="url">
          <Input
            autoComplete="off"
            type="password"
            placeholder={channel ? t("keepUrl") : "https://…"}
            required={!channel}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </Field>
        <Toggle label="enabled" checked={enabled} onChange={toggle} />
        {channel && (
          <div>
            <b>{t("affected")}</b>
            {channel.uses.map((r, i) => (
              <div key={i}>
                {r.name} · {r.title}
              </div>
            ))}
            {channel.defaults.map((p) => (
              <div key={p.name}>
                {p.name} · {t("projectDefaults")}
              </div>
            ))}
          </div>
        )}
        {error && (
          <div className="notice" role="alert">
            {error}
          </div>
        )}
        <Actions close={close} disabled={!changed} />
      </form>
    </Modal>
  );
}
export function ChannelSettings({
  close,
  onSaved,
}: {
  close: () => void;
  onSaved?: (v: Targets) => void;
}) {
  const {
    board,
    notifications: { channels, available },
  } = useProject();
  const [base] = useState(board);
  const [initial] = useState(() => defaults(base, channels));
  const [value, set] = useState(initial);
  const [editing, edit] = useState<Channel | "new">();
  async function test(c: Channel) {
    if (!confirm(t("testPrompt", { name: c.name }))) return;
    const res = await call("test_channel", {
      channelId: c.id,
      version: c.version,
    });
    if (res.ok) toast.success(t("sent") + " · " + res.result);
    else toast.error(t("failures") + " · " + res.result);
  }
  return (
    <Modal title={t("channelSettings")} close={close}>
      <div className="row wrap">
        <b>{t("workspaceChannels")}</b>
        <span className="grow" />
        {available && (
          <Button size="sm" onClick={() => edit("new")}>
            {t("addChannel")}
          </Button>
        )}
      </div>
      {!available && <p className="notice">{t("serverSetup")}</p>}
      {channels.map((c) => (
        <div key={c.id} className="row wrap channelEntry">
          <div className="grow">
            <b>{c.name}</b> · {c.host}
            <small>
              {!c.allowed ? t("hookHost") : !c.enabled ? t("off") : ""}{" "}
              {t("affected")} · {c.uses.length + c.defaults.length}
            </small>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={!c.enabled || !c.allowed}
            onClick={() => void test(c).catch(ignore)}
          >
            {t("testSend")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => edit(c)}>
            {t("edit")}
          </Button>
        </div>
      ))}
      <form
        data-unsaved={!same(initial, value)}
        onSubmit={(e) => {
          e.preventDefault();
          void call("save_defaults", {
            projectId: base.id,
            version: base.defaultsVersion,
            rule: value,
          })
            .then(() => {
              onSaved?.(value);
              close();
            })
            .catch(ignore);
        }}
      >
        <b>{t("projectDefaults")}</b>
        <TargetPicker value={value} set={set} />
        <small>{t("defaultHint")}</small>
        {base.defaultsVersion !== board.defaultsVersion && (
          <p role="alert">{t("conflict")}</p>
        )}
        <Actions
          close={close}
          disabled={
            base.defaultsVersion !== board.defaultsVersion ||
            (!value.board &&
              !channels.some(
                (c) =>
                  value.channelIds.includes(c.id) && c.enabled && c.allowed,
              ))
          }
        />
      </form>
      {editing && (
        <EditChannel
          channel={editing === "new" ? undefined : editing}
          close={() => edit(undefined)}
        />
      )}
    </Modal>
  );
}
