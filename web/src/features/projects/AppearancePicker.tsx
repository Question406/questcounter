import { Check, Pipette, Sparkles } from "lucide-react";
import { t } from "@/locales/strings";
import {
  iconKeys,
  isIcon,
  palette,
  resolveMark,
  type IconKey,
  type ProjectLabel,
} from "./appearance";
import { icons } from "./ProjectMark";
import "./appearancePicker.css";

export function iconLabel(icon: string) {
  return isIcon(icon) ? t(`icon_${icon}`) : t("matchByName");
}

function MatchButton({
  active,
  label,
  reset,
}: {
  active: boolean;
  label: string;
  reset: () => void;
}) {
  return (
    <button
      type="button"
      className="matchProject"
      aria-label={label}
      aria-pressed={active}
      onClick={reset}
    >
      <Sparkles />
      {t("matchByName")}
    </button>
  );
}

export function AppearancePicker({
  project,
  onIcon,
  onColor,
}: {
  project: ProjectLabel;
  onIcon: (icon: string) => void;
  onColor: (color: string) => void;
}) {
  const { icon, color, autoIcon, autoColor } = resolveMark(project);
  const custom = !!project.color && !palette.some((hex) => hex === color);
  return (
    <div className="appearancePicker">
      <div role="group" aria-label={t("projectIcon")}>
        <div className="appearanceTitle">
          {t("projectIcon")}
          <span aria-live="polite">{iconLabel(icon)}</span>
          <MatchButton
            active={!project.icon}
            label={t("matchProjectIcon", { icon: iconLabel(autoIcon) })}
            reset={() => onIcon("")}
          />
        </div>
        <div className="appearanceGrid">
          {iconKeys.map((id: IconKey) => {
            const Icon = icons[id];
            return (
              <button
                key={id}
                type="button"
                title={iconLabel(id)}
                aria-label={iconLabel(id)}
                aria-pressed={icon === id}
                onClick={() => onIcon(id)}
              >
                <Icon />
              </button>
            );
          })}
        </div>
      </div>
      <div role="group" aria-label={t("projectColor")}>
        <div className="appearanceTitle">
          {t("projectColor")}
          <span>{color.toUpperCase()}</span>
          <MatchButton
            active={!project.color}
            label={t("matchProjectColor", { color: autoColor })}
            reset={() => onColor("")}
          />
        </div>
        <div className="appearanceGrid colorChoices">
          {palette.map((hex) => (
            <button
              type="button"
              key={hex}
              aria-label={hex}
              title={hex}
              aria-pressed={color === hex}
              onClick={() => onColor(hex)}
            >
              <span style={{ backgroundColor: hex }}>
                {hex === color && <Check />}
              </span>
            </button>
          ))}
          <label
            className="customProjectColor"
            data-selected={custom}
            title={t("customProjectColor")}
          >
            <Pipette />
            <input
              type="color"
              aria-label={t("customProjectColor")}
              value={color}
              onChange={(e) => onColor(e.target.value)}
            />
          </label>
        </div>
      </div>
    </div>
  );
}
