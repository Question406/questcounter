import { useState, type ReactNode } from "react";
import { Search, X, Ellipsis } from "lucide-react";

import { t, type MessageKey } from "@/locales/strings";
import { useApp } from "@/state/store";
import { Button } from "@/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/ui/dropdown-menu";

import "./page.css";

export function DataPage({
  title,
  icon,
  actions,
  children,
  global = false,
}: {
  title: MessageKey;
  icon: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  global?: boolean;
}) {
  return (
    <div className="labScroll">
      <section className={"labPage" + (global ? " globalPage" : "")}>
        <div className="labBar">
          {global ? (
            <h1>
              {icon}
              {t(title)}
            </h1>
          ) : (
            <h2>
              {icon}
              {t(title)}
            </h2>
          )}
          <span className="grow" />
          {actions}
        </div>
        {children}
      </section>
    </div>
  );
}
export function IconAction({
  label,
  click,
  children,
  selected,
}: {
  label: MessageKey;
  click: () => void;
  children: ReactNode;
  selected?: boolean;
}) {
  return (
    <button
      type="button"
      className={"labIcon" + (selected ? " marked" : "")}
      title={t(label)}
      aria-label={t(label)}
      disabled={useApp((s) => s.pending)}
      onClick={click}
    >
      {children}
    </button>
  );
}
export function Options({ children }: { children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label={t("labOptions")}>
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="labMenu">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
export function ListSearch({
  value,
  change,
}: {
  value: string;
  change: (s: string) => void;
}) {
  const [open, show] = useState(false);
  function close() {
    change("");
    show(false);
  }
  return open ? (
    <div className="labSearch">
      <Search />
      <input
        aria-label={t("labSearch")}
        autoFocus
        placeholder={t("labSearch")}
        value={value}
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
        }}
        onChange={(e) => change(e.target.value)}
      />
      <IconAction label="close" click={close}>
        <X />
      </IconAction>
    </div>
  ) : (
    <IconAction label="labSearch" click={() => show(true)}>
      <Search />
    </IconAction>
  );
}
