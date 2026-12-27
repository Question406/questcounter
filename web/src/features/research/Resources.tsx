import { PageStatus } from "@/shared/pages/PageStatus";
import { useApp } from "@/state/store";
import { useDraft } from "@/shared/editing/useDraft";
import { DraftBanner } from "@/shared/editing/DraftBanner";
import { useState, useEffect } from "react";
import {
  Library,
  Code2,
  FileText,
  BookOpen,
  Folder,
  HardDrive,
  Link2,
  Pin,
  Plus,
  Copy,
  Pencil,
  Trash2,
  ArrowUpRight,
} from "lucide-react";
import { type Board } from "@/domain/board";
import { call } from "@/state/mutations";
import { t } from "@/locales/strings";
import { useCreate } from "@/state/useCreate";
import { same } from "@/shared/editing/changes";
import { Button } from "@/ui/button";
import { Choice } from "@/ui/choice";
import { Toggle } from "@/ui/toggle";
import { Input } from "@/ui/input";
import { DropdownMenuItem } from "@/ui/dropdown-menu";
import { Modal, Field, Actions, ignore } from "@/shared/editing/fields";
import {
  DataPage,
  IconAction,
  Options,
  ListSearch,
} from "@/shared/pages/DataPage";
import { usePageQuery } from "@/shared/pages/usePageQuery";
import { copyText } from "@/shared/pages/copyText";

const kinds = {
  github: Code2,
  overleaf: FileText,
  drive: HardDrive,
  paper: BookOpen,
  directory: Folder,
  link: Link2,
};
type Kind = keyof typeof kinds;
type Resource = {
  id: number;
  name: string;
  url: string;
  kind: Kind;
  pinned: number;
  version: number;
};
const label = (k: Kind) =>
  ({
    github: "GitHub",
    overleaf: "Overleaf",
    drive: "Google Drive",
    paper: t("resPaper"),
    directory: t("resDir"),
    link: t("resLink"),
  })[k];
function ResourceEditor({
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
  const create = useCreate();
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
    void (base ? call : create)("save_resource", {
      projectId,
      ...v,
      resourceId: base?.id,
      expectedVersion: base?.version,
    })
      .then(() => {
        cloud.done();
        close();
      })
      .catch(ignore);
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

export default function Resources({ board }: { board: Board }) {
  const page = usePageQuery<Resource[]>("projects/" + board.id + "/resources");
  const { value: items } = page;
  const focus = useApp((s) => s.entryId);
  const [editor, edit] = useState<{ base?: Resource }>();
  const [query, find] = useState("");
  const [expanded, expand] = useState(0);
  const active = board.status === "ACTIVE";
  useEffect(() => {
    if (items && focus)
      document
        .getElementById("resource-" + focus)
        ?.scrollIntoView({ block: "nearest" });
  }, [focus, !!items]);
  const list = items?.filter((r) =>
    (r.name + " " + label(r.kind) + " " + r.url)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function row(r: Resource) {
    const Icon = kinds[r.kind],
      path = r.kind === "directory";
    const identity = (
      <>
        <span className={"labTile" + (r.pinned ? " tinted" : "")}>
          <Icon />
        </span>
        <span className="labText">
          <strong>{r.name}</strong>
          <small>
            {label(r.kind)} ·{" "}
            {path ? r.url : (URL.parse(r.url)?.hostname ?? r.url)}
          </small>
        </span>
      </>
    );
    return (
      <div key={r.id} id={"resource-" + r.id}>
        <div className={"labRow" + (focus === r.id ? " focused" : "")}>
          {path ? (
            <button
              className="labMain"
              onClick={() => expand(expanded === r.id ? 0 : r.id)}
              aria-expanded={expanded === r.id}
            >
              {identity}
            </button>
          ) : (
            <a
              className="labMain"
              rel="noreferrer noopener"
              target="_blank"
              href={r.url}
            >
              {identity}
              <ArrowUpRight className="labMeta" />
            </a>
          )}
          <IconAction label="copyRef" click={() => void copyText(r.url)}>
            <Copy />
          </IconAction>
          {active && (
            <>
              <IconAction
                label={r.pinned ? "resUnpin" : "resPin"}
                selected={!!r.pinned}
                click={() =>
                  void call("save_resource", {
                    projectId: board.id,
                    expectedVersion: r.version,
                    resourceId: r.id,
                    kind: r.kind,
                    name: r.name,
                    url: r.url,
                    pinned: !r.pinned,
                  }).catch(ignore)
                }
              >
                <Pin />
              </IconAction>
              <Options>
                <DropdownMenuItem onSelect={() => edit({ base: r })}>
                  <Pencil />
                  {t("edit")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    if (confirm(t("resDelete") + " " + r.name))
                      void call("delete_resource", {
                        projectId: board.id,
                        resourceId: r.id,
                        expectedVersion: r.version,
                      }).catch(ignore);
                  }}
                >
                  <Trash2 />
                  {t("remove")}
                </DropdownMenuItem>
              </Options>
            </>
          )}
        </div>
        {path && expanded === r.id && <pre className="labPath">{r.url}</pre>}
      </div>
    );
  }
  return (
    <DataPage
      title="resources"
      icon={<Library />}
      actions={
        <>
          <ListSearch value={query} change={find} />
          {active && (
            <Button size="sm" onClick={() => edit({})}>
              <Plus />
              {t("resAdd")}
            </Button>
          )}
        </>
      }
    >
      <PageStatus {...page} />
      {list?.map(row)}
      {list?.length === 0 && (
        <p className="labBlank">{t(query ? "labNoHits" : "resEmpty")}</p>
      )}
      {editor && (
        <ResourceEditor
          base={editor.base}
          projectId={board.id}
          close={() => edit(undefined)}
        />
      )}
    </DataPage>
  );
}
