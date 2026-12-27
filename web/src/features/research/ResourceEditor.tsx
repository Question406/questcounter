import { useState } from "react";
import { Library, Folder, Pin } from "lucide-react";

import { t } from "@/locales/strings";
import { same } from "@/shared/editing/changes";
import { DraftBanner } from "@/shared/editing/DraftBanner";
import { Modal, Field, Actions } from "@/shared/editing/fields";
import { useDraft } from "@/shared/editing/useDraft";
import { alreadyReported } from "@/state/mutations";
import { useFormCommand } from "@/state/useFormCommand";
import { Choice } from "@/ui/choice";
import { Input } from "@/ui/input";
import { Toggle } from "@/ui/toggle";

import { kinds, label, type Kind, type Resource } from "./resource";

export function ResourceEditor({
  base,
  projectId,
  close,
}: {
  base?: Resource;
  projectId: number;
  close: () => void;
}) {
  const initial = {
    name: base?.name ?? "",
    url: base?.url ?? "",
    kind: base?.kind ?? "link",
    pinned: !!base?.pinned,
  };
  const [v, update] = useState(initial);
  const [manual, choose] = useState(!!base);
  const cloud = useDraft(
    "resource:" + projectId + ":" + (base?.id ?? 0),
    initial,
    v,
    update,
    base?.version,
  );
  const submit = useFormCommand();
  function change(url: string) {
    let kind = v.kind;
    if (!manual) {
      const s = url.trim();
      kind =
        /^(\/|~\/|[^/\s:]+:[~/])/u.test(s) && !/^https?:/i.test(s)
          ? "directory"
          : /https?:\/\/(www\.)?github\.com\//i.test(s)
            ? "github"
            : /https?:\/\/(www\.)?overleaf\.com\//i.test(s)
              ? "overleaf"
              : /https?:\/\/(drive|docs)\.google\.com\//i.test(s)
                ? "drive"
                : /arxiv\.org|\.pdf(?:\?|$)/i.test(s)
                  ? "paper"
                  : "link";
    }
    update({ ...v, kind, url });
  }
  function save() {
    void submit("save_resource", {
      projectId,
      ...v,
      resourceId: base?.id,
      expectedVersion: base?.version,
    })
      .then(() => {
        cloud.done();
        close();
      })
      .catch(alreadyReported);
  }
  return (
    <Modal
      icon={<Library />}
      title={t(base ? "resEdit" : "resAdd")}
      close={close}
    >
      <form
        className="labForm"
        data-unsaved={!cloud.synced && !same(initial, v)}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <DraftBanner {...cloud} />
        <Field label="resLabel">
          <Input
            autoFocus
            required
            maxLength={160}
            value={v.name}
            onChange={(e) => update({ ...v, name: e.target.value })}
          />
        </Field>
        <Field label={v.kind === "directory" ? "resPath" : "resTarget"}>
          <Input
            required
            maxLength={4096}
            placeholder={v.kind === "directory" ? "host:~/…" : "https://…"}
            value={v.url}
            onChange={(e) => change(e.target.value)}
          />
        </Field>
        <div className="properties">
          <Choice
            name="resKind"
            property
            value={v.kind}
            icon={<Folder />}
            options={Object.entries(kinds).map(([key, Icon]) => ({
              value: key,
              label: label(key as Kind),
              icon: <Icon />,
            }))}
            onChange={(s) => {
              choose(true);
              update({ ...v, kind: s as Kind });
            }}
          />
          <Toggle
            label="resPin"
            icon={<Pin />}
            checked={v.pinned}
            onChange={(pinned) => update({ ...v, pinned })}
          />
        </div>
        <Actions
          close={close}
          disabled={!v.name.trim() || !v.url.trim() || same(initial, v)}
        />
      </form>
    </Modal>
  );
}
