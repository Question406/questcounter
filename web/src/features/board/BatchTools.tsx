import { BatchEditor } from "./BatchEditor";
import { Selection } from "./Selection";
import { useContext, useState, type ReactNode } from "react";
import { SquareCheck, X, Pencil } from "lucide-react";
import { type Board, type Columns } from "@/domain/board";
import { t } from "@/locales/strings";
import { Button } from "@/ui/button";
import "./batch.css";

export function BatchTools({
  board,
  visible,
  children,
}: {
  board: Board;
  visible: Columns;
  children: ReactNode;
}) {
  const { selected, change } = useContext(Selection);
  const [editing, show] = useState(false);
  if (!selected) return children;
  const list = Object.values(visible)
    .flat()
    .filter((x) => x.status !== "DONE");
  const stale = selected.some(
    (t) => !list.some((x) => t.id === x.id && t.version === x.version),
  );
  const all = selected.length === list.length && !stale;
  return (
    <div className="toolbar row wrap batchBar">
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={t("close")}
        onClick={() => change()}
      >
        <X />
      </Button>
      <b>{t("batchCount", { count: selected.length })}</b>
      <Button size="sm" variant="ghost" onClick={() => change(all ? [] : list)}>
        <SquareCheck />
        {all ? t("batchDeselect") : t("batchAll")}
      </Button>
      <span className="grow" />
      {stale ? (
        <small role="alert">{t("batchOutdated")}</small>
      ) : selected.length > 200 ? (
        <small role="alert">{t("batchLimit")}</small>
      ) : null}
      <Button
        size="sm"
        disabled={!selected.length || stale || selected.length > 200}
        onClick={() => show(true)}
      >
        <Pencil />
        {t("batch_tasks")}
      </Button>
      {editing && (
        <BatchEditor
          board={board}
          selected={selected}
          stale={stale}
          close={(saved = false) => {
            show(false);
            if (saved) change();
          }}
        />
      )}
    </div>
  );
}
