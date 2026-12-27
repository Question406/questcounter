import { ResourceEditor } from "./ResourceEditor";
import { kinds, label, type Resource } from "./resource";
import { PageStatus } from "@/shared/pages/PageStatus";
import { useApp } from "@/state/store";
import { useState, useEffect } from "react";
import {
  Library,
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
import { Button } from "@/ui/button";
import { DropdownMenuItem } from "@/ui/dropdown-menu";
import { ignore } from "@/shared/editing/fields";
import {
  DataPage,
  IconAction,
  Options,
  ListSearch,
} from "@/shared/pages/DataPage";
import { usePageQuery } from "@/shared/pages/usePageQuery";
import { copyText } from "@/shared/pages/copyText";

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
