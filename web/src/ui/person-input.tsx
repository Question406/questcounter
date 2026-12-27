import { useId, useRef, useState } from "react";
import { Check, ChevronDown, UserRound } from "lucide-react";
import { Popover } from "radix-ui";

import { t } from "@/locales/strings";

import { match } from "./match";
import { usePlacement } from "./property";

// Free-form names stay editable even when the project has no previous owners.
export function PersonInput({
  value,
  onChange,
  people,
  property = false,
  disabled,
  required,
}: {
  value: string;
  onChange: (value: string) => void;
  people: string[];
  property?: boolean;
  disabled?: boolean;
  required?: boolean;
}) {
  const placement = usePlacement(property);
  const [open, show] = useState(false);
  const [index, move] = useState(0);
  const [all, showAll] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const list = useId();
  const matches = all ? people : people.filter((p) => match(p, value));
  const visible = open && !!matches.length;
  function choose(person: string) {
    onChange(person);
    show(false);
    input.current?.focus();
  }
  function expand() {
    showAll(true);
    move(0);
    show(true);
  }
  return (
    <div className={property ? "personProperty" : "field personPicker"}>
      {!property && <label htmlFor={list + "-input"}>{t("owner")}</label>}
      <Popover.Root open={visible} onOpenChange={show}>
        <Popover.Anchor asChild>
          <div
            className={property ? "propertyRow" : "controlFace"}
            data-state={visible ? "open" : "closed"}
          >
            {property ? (
              <label htmlFor={list + "-input"} className="propertyName">
                <UserRound />
                {t("owner")}
              </label>
            ) : (
              <UserRound />
            )}
            <input
              ref={input}
              autoComplete="off"
              maxLength={60}
              required={required}
              disabled={disabled}
              id={list + "-input"}
              value={value}
              placeholder={t("unsetOwner")}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={visible}
              aria-controls={visible ? list : undefined}
              aria-activedescendant={visible ? list + index : undefined}
              onClick={expand}
              onChange={(e) => {
                onChange(e.target.value);
                showAll(false);
                move(0);
                show(true);
              }}
              onBlur={() => show(false)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  if (!visible) return expand();
                  const next =
                    (index +
                      (e.key === "ArrowDown" ? 1 : -1) +
                      matches.length) %
                    matches.length;
                  move(next);
                  document
                    .getElementById(list + next)
                    ?.scrollIntoView({ block: "nearest" });
                } else if (e.key === "Enter" && visible) {
                  e.preventDefault();
                  if (matches[index]) choose(matches[index]);
                }
              }}
            />
            {people.length > 0 && !disabled && (
              <button
                type="button"
                aria-label={t("recentOwners")}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  input.current?.focus();
                  if (visible) show(false);
                  else expand();
                }}
              >
                <ChevronDown className="disclose" />
              </button>
            )}
          </div>
        </Popover.Anchor>
        <Popover.Portal>
          <Popover.Content
            {...placement}
            collisionPadding={10}
            className={
              "pickPanel optionPanel" + (property ? " propertyOptions" : "")
            }
            aria-label={t("recentOwners")}
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onInteractOutside={(e) => {
              if (input.current?.parentElement?.contains(e.target as Node))
                e.preventDefault();
            }}
          >
            <div
              className="pickList"
              role="listbox"
              id={list}
              aria-label={t("recentOwners")}
            >
              {matches.map((p, i) => (
                <button
                  className="pickItem"
                  type="button"
                  key={p}
                  role="option"
                  id={list + i}
                  tabIndex={-1}
                  data-active={i === index}
                  aria-selected={value === p}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(p)}
                >
                  <span className="personDot">{Array.from(p)[0]}</span>
                  <span>{p}</span>
                  {value === p && <Check className="pickCheck" />}
                </button>
              ))}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
