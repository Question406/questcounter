import { useState } from "react";
import { Inbox, Search, X, PanelLeftClose, Menu, Undo2 } from "lucide-react";
import { t } from "@/locales/strings";
import { undo } from "@/state/mutations";
import { useUndo } from "@/state/undoTickets";
import { useApp } from "@/state/store";
import { Wordmark } from "@/ui/brand";
import { CalendarCard } from "./CalendarCard";
import type { Item } from "./calendarLayout";
export function CalendarPool({
  items,
  close,
  openMenu,
  target,
  drawer = false,
}: {
  items: Item[];
  close: () => void;
  openMenu: () => void;
  target: boolean;
  drawer?: boolean;
}) {
  const [query, search] = useState<string>();
  const canUndo = useUndo((s) => s.length > 0);
  const online = useApp((s) => s.online);
  const pending = useApp((s) => s.pending);
  const needle = query?.trim().toLowerCase();
  const rows = needle
    ? items.filter((x) =>
        (x.title + " #" + x.taskId + " " + x.project.name)
          .toLowerCase()
          .includes(needle),
      )
    : items;
  return (
    <section className="calPool" data-pool="" data-target={target}>
      {!drawer && (
        <div className="calBrand">
          <button aria-label={t("menu")} title={t("menu")} onClick={openMenu}>
            <Menu />
            <Wordmark />
          </button>
          <button
            className="calSquare"
            aria-label={t("calCollapse")}
            title={t("calCollapse")}
            onClick={close}
          >
            <PanelLeftClose />
          </button>
        </div>
      )}
      <div className="calPoolHead">
        <div>
          <h2>
            <Inbox />
            {t("calPool")}
            <span>{rows.length}</span>
          </h2>
          <button
            className="calSquare"
            aria-label={t(query === undefined ? "daySearch" : "cancel")}
            onClick={() => search(query === undefined ? "" : undefined)}
          >
            {query === undefined ? <Search /> : <X />}
          </button>
        </div>
        {query === undefined ? (
          <small>{t(drawer ? "calChoose" : "calDrag")}</small>
        ) : (
          <input
            autoFocus
            type="search"
            aria-label={t("daySearch")}
            placeholder={t("daySearch")}
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                search(undefined);
              }
            }}
          />
        )}
      </div>
      <div className="calPoolList">
        {rows.map((item) => (
          <CalendarCard item={item} key={item.taskId} form="pool" />
        ))}
        {!rows.length && <p>{t(needle ? "dayNoTasks" : "calNone")}</p>}
      </div>
      <div className="calPoolFoot">
        <span className={online ? "on" : ""} />
        {t(pending ? "saving" : online ? "synced" : "connecting")}
        {canUndo && (
          <button disabled={pending} onClick={() => void undo()}>
            <Undo2 />
            {t("undo")}
          </button>
        )}
      </div>
    </section>
  );
}
