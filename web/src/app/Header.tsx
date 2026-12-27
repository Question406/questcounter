import { ChevronRight, Menu, Plus, Search, PanelLeft } from "lucide-react";

import { Inbox } from "@/features/inbox/Inbox";
import { t } from "@/locales/strings";
import { capture, commands } from "@/state/launcher";
import { go } from "@/state/navigation";
import { useApp } from "@/state/store";
import { Wordmark } from "@/ui/brand";
import { Button } from "@/ui/button";

import { Appearance } from "./Appearance";

export function Header({
  open,
  collapse,
}: {
  open: () => void;
  collapse: () => void;
}) {
  const data = useApp((s) => s.data);
  const projectId = useApp((s) => s.projectId);
  const p = data?.projects.find((p) => p.id === projectId);
  return (
    <header className="row">
      <Button
        variant="ghost"
        size="icon-sm"
        className="mobile"
        aria-label={t("menu")}
        onClick={open}
      >
        <Menu />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        className="desktop"
        aria-label={t("menu")}
        onClick={collapse}
      >
        <PanelLeft />
      </Button>
      <button
        className="compact-brand"
        aria-label={t("overview")}
        onClick={() => go()}
      >
        <Wordmark />
      </button>
      {p ? (
        <>
          <button className="crumb" onClick={() => go()}>
            {t("overview")}
          </button>
          <ChevronRight className="muted" />
          <span className="truncate">{p.name}</span>
        </>
      ) : (
        <span className="workspace-name">{t("unnamed")}</span>
      )}
      <span className="grow" />
      {data?.paused && <small>{t("paused")}</small>}
      <div className="row controls">
        <button
          title={t("commands")}
          aria-label={t("commands")}
          className="cmdTrigger"
          onClick={() => commands(true)}
        >
          <Search />
          <span>{t("cmdSearch")}</span>
          <kbd>
            {/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl "}K
          </kbd>
        </button>
        <Button
          className="quickTrigger"
          aria-label={t("quickAdd")}
          title={t("quickAdd")}
          size="sm"
          variant="ghost"
          onClick={() => capture("")}
        >
          <Plus />
          <span>{t("quickAdd")}</span>
        </Button>
        <Inbox />
        <Appearance />
      </div>
    </header>
  );
}
