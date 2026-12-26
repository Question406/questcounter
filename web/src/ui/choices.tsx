import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Property, usePlacement, usePickerContent } from "./property";
import { Popover } from "radix-ui";
import { Check, ChevronDown, Search, UserRound } from "lucide-react";
import { t, type MessageKey } from "@/locales/strings";

export type Option = {
  value: string;
  label: string;
  icon?: ReactNode;
  detail?: string;
  keywords?: string;
};

function match(text: string, q: string) {
  return text
    .toLowerCase()
    .replaceAll("_", " ")
    .includes(q.toLowerCase().trim().replaceAll("_", " "));
}

export function Choice({
  name,
  options: entries,
  describe,
  value,
  onChange,
  icon,
  search,
  compact = false,
  property = false,
  labeled = !property,
}: {
  name: MessageKey;
  options: Option[];
  describe?: (option: Option) => Option;
  value: string;
  onChange: (value: string) => void;
  icon?: ReactNode;
  search?: MessageKey;
  compact?: boolean;
  labeled?: boolean;
  property?: boolean;
}) {
  const placement = usePlacement(property);
  const [open, setOpen] = useState(false);
  const content = usePickerContent(open, setOpen);
  const [query, find] = useState("");
  const [active, highlight] = useState(0);
  const list = useId();
  // Large lists can defer expensive per-item details until the menu opens.
  const options = useMemo(
    () =>
      !describe
        ? entries
        : entries.map((o) => (open || o.value === value ? describe(o) : o)),
    [entries, describe, open, value],
  );
  const current = options.find((o) => o.value === value);
  const filtered = query
    ? options.filter((o) =>
        match([o.label, o.value, o.detail, o.keywords].join(" "), query),
      )
    : options;
  const searchable = !!search || options.length > 7;
  const activeId = filtered[active] ? list + "-" + active : undefined;
  useEffect(() => {
    if (open && activeId)
      document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [open, activeId, query]);

  function select(option: Option) {
    setOpen(false);
    onChange(option.value);
  }

  const keys = {
    "aria-activedescendant": activeId,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.nativeEvent.isComposing) return;
      const n = filtered.length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (n) highlight((active + (e.key === "ArrowDown" ? 1 : -1) + n) % n);
      } else if (e.key === "Enter" || (!searchable && e.key === " ")) {
        if (filtered[active]) select(filtered[active]);
      } else if (!searchable && (e.key === "Home" || e.key === "End")) {
        highlight(e.key === "Home" ? 0 : n - 1);
      } else if (
        !searchable &&
        e.key.length === 1 &&
        !e.altKey &&
        !e.metaKey &&
        !e.ctrlKey
      ) {
        const index = filtered.findIndex((o) =>
          o.label.toLowerCase().startsWith(e.key.toLowerCase()),
        );
        if (index >= 0) highlight(index);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    },
  };
  return (
    <div
      className={
        "choiceField" +
        (compact ? " compactChoice" : "") +
        (labeled ? " field" : "")
      }
    >
      {labeled && <span>{t(name)}</span>}
      <Popover.Root
        open={open}
        onOpenChange={(v) => {
          if (v) {
            find("");
            highlight(
              Math.max(
                0,
                options.findIndex((o) => o.value === value),
              ),
            );
          }
          setOpen(v);
        }}
      >
        <Popover.Trigger
          type="button"
          className={property ? "propertyRow" : "controlFace choiceFace"}
          aria-label={t(name)}
          aria-description={[current?.label ?? value, current?.detail]
            .filter(Boolean)
            .join(" ")}
          title={current?.label ?? value}
          onKeyDown={(e) => {
            if (["ArrowUp", "ArrowDown"].includes(e.key) && !open) {
              e.preventDefault();
              e.currentTarget.click();
            }
          }}
        >
          {property ? (
            <Property name={name} icon={icon} detail={current?.detail}>
              {current?.label ?? value}
            </Property>
          ) : (
            <>
              {current?.icon ?? icon}
              <span className="truncate">{current?.label ?? value}</span>
              {current?.detail && <small>{current.detail}</small>}
              <ChevronDown className="disclose" />
            </>
          )}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            ref={content}
            {...placement}
            collisionPadding={10}
            aria-label={t(name)}
            className={
              "pickPanel optionPanel" +
              (search ? " wideOptions" : "") +
              (property ? " propertyOptions" : "")
            }
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              const root = document.getElementById(list);
              (root?.parentElement?.querySelector("input") ?? root)?.focus({
                preventScroll: true,
              });
              if (activeId)
                document
                  .getElementById(activeId)
                  ?.scrollIntoView({ block: "nearest" });
            }}
          >
            {searchable && (
              <div className="searchOptions">
                <Search />
                <input
                  type="text"
                  autoComplete="off"
                  role="combobox"
                  aria-label={t(search ?? "findOption")}
                  aria-expanded="true"
                  aria-controls={list}
                  placeholder={t(search ?? "findOption")}
                  value={query}
                  onChange={(e) => {
                    find(e.target.value);
                    highlight(0);
                  }}
                  {...keys}
                />
              </div>
            )}
            <div
              id={list}
              className="pickList"
              role="listbox"
              aria-label={t(name)}
              tabIndex={-1}
              {...(!searchable ? keys : {})}
            >
              {filtered.map((o, i) => (
                <button
                  className="pickItem"
                  type="button"
                  tabIndex={-1}
                  key={o.value}
                  id={list + "-" + i}
                  role="option"
                  aria-selected={o.value === value}
                  data-active={i === active}
                  onClick={() => select(o)}
                  onPointerMove={(e) => {
                    if (e.pointerType === "mouse") highlight(i);
                  }}
                >
                  {o.icon}
                  <span>{o.label}</span>
                  {o.detail && <small>{o.detail}</small>}
                  {o.value === value && <Check className="pickCheck" />}
                </button>
              ))}
              {!filtered.length && (
                <div className="pickEmpty">{t("noOptions")}</div>
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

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

export function Toggle({
  label,
  checked,
  onChange,
  icon,
}: {
  label: MessageKey;
  checked: boolean;
  onChange: (checked: boolean) => void;
  icon?: ReactNode;
}) {
  return (
    <label className="toggleRow">
      {icon}
      <span>{t(label)}</span>
      <input
        className="toggleTrack"
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
