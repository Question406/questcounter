import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  CornerDownLeft,
  Search,
} from "lucide-react";

import { t } from "@/locales/strings";
import type { ProjectView } from "@/state/routes";
import { Dialog, DialogContent, DialogTitle } from "@/ui/dialog";

import { useCommandItems } from "./useCommandItems";

import "./commands.css";

export default function CommandMenu({ create }: { create: () => void }) {
  const [query, search] = useState("");
  const [choosing, pick] = useState<ProjectView | "">("");
  const [active, select] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const q = query.trim();
  function reset(value: string) {
    search(value);
    select(0);
  }
  function choose(show: ProjectView | "") {
    pick(show);
    reset("");
    input.current?.focus();
  }
  const { items, loading, failed, close } = useCommandItems(
    q,
    choosing,
    choose,
    create,
  );
  useEffect(() => {
    document
      .getElementById("qc-result-" + active)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, items.length]);
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent
        className="commandPanel"
        showCloseButton={false}
        aria-describedby={undefined}
        onEscapeKeyDown={(e) => {
          if (choosing) {
            e.preventDefault();
            choose("");
          }
        }}
      >
        <DialogTitle className="sr-only">{t("commands")}</DialogTitle>
        <div className="commandSearch">
          {choosing ? (
            <button aria-label={t("cmdBack")} onClick={() => choose("")}>
              <ArrowLeft />
            </button>
          ) : (
            <Search />
          )}
          <input
            ref={input}
            autoFocus
            role="combobox"
            aria-label={t("commands")}
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls="qc-results"
            aria-activedescendant={
              items[active] ? "qc-result-" + active : undefined
            }
            value={query}
            maxLength={200}
            placeholder={t(choosing ? "searchProject" : "searchAll")}
            onChange={(e) => reset(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                if (items.length)
                  select(
                    (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
                      items.length,
                  );
              } else if (e.key === "Enter") {
                e.preventDefault();
                items[active]?.run();
              } else if (e.key === "Backspace" && !query && choosing)
                choose("");
            }}
          />
          <button aria-label={t("close")} onClick={close}>
            <kbd>Esc</kbd>
          </button>
        </div>
        <div
          role="listbox"
          id="qc-results"
          className="commandList"
          aria-label={t("cmdResults")}
        >
          {items.map((item, i) => (
            <div key={item.group + "-" + i}>
              {items[i - 1]?.group !== item.group && (
                <div className="commandGroup">{item.group}</div>
              )}
              <button
                role="option"
                aria-selected={i === active}
                id={"qc-result-" + i}
                tabIndex={-1}
                onMouseMove={() => {
                  if (active !== i) select(i);
                }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={item.run}
              >
                {item.icon}
                <span>{item.title}</span>
                {item.detail && <small>{item.detail}</small>}
                {active === i && <CornerDownLeft />}
              </button>
            </div>
          ))}
          {loading ? (
            <div className="commandGroup">{t("cmdSearching")}</div>
          ) : failed ? (
            <div className="commandGroup">{t("cmdSearchFail")}</div>
          ) : !items.length ? (
            <div className="commandGroup">{t("cmdNoResults")}</div>
          ) : null}
        </div>
        <div className="commandFoot">
          <kbd>
            <ArrowUp />
          </kbd>
          <kbd>
            <ArrowDown />
          </kbd>
          {t("cmdChoose")}
          <span className="grow" />
          {t("cmdOpen")}
          <kbd>
            <CornerDownLeft />
          </kbd>
        </div>
      </DialogContent>
    </Dialog>
  );
}
