import { Check, Globe2, Moon, Sun } from "lucide-react";

import { t, catalogs, language, locales, useLocale } from "@/locales/strings";
import { useApp, prefer } from "@/state/store";
import { Button } from "@/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/ui/dropdown-menu";

export function Appearance() {
  const lang = useLocale();
  const dark = useApp((s) => s.prefs.dark);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            className="language-trigger"
            variant="ghost"
            size="sm"
            aria-label={t("language")}
            title={t("language")}
          >
            <Globe2 />
            <span lang={lang}>{t("selfName")}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="language-menu">
          {locales.map((locale) => (
            <DropdownMenuItem
              key={locale}
              lang={locale}
              onSelect={() => language(locale)}
            >
              {catalogs[locale].selfName}
              <span className="grow" />
              {locale === lang && <Check />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <div className="theme-switch" role="group" aria-label={t("theme")}>
        {(
          [
            ["light", Sun],
            ["dark", Moon],
          ] as const
        ).map(([mode, Icon]) => (
          <button
            key={mode}
            type="button"
            title={t(mode)}
            aria-label={t(mode)}
            aria-pressed={dark === (mode === "dark")}
            onClick={() => prefer({ dark: mode === "dark" })}
          >
            <Icon />
          </button>
        ))}
      </div>
    </>
  );
}
