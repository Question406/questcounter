import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/ui/button";
import { t, type MessageKey } from "@/locales/strings";
import { call } from "@/state/mutations";

export function useCreate() {
  const last = useRef({ body: "", requestId: "" });
  return (op: string, params: Record<string, unknown>) => {
    const body = JSON.stringify([op, params]);
    if (last.current.body !== body)
      last.current = {
        body,
        requestId: Array.from(crypto.getRandomValues(new Uint32Array(4))).join(
          "-",
        ),
      };
    return call(op, { ...params, requestId: last.current.requestId });
  };
}
export const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export function canClose(container: Element | null) {
  return (
    !container?.querySelector('[data-unsaved="true"]') ||
    window.confirm(t("discard"))
  );
}
window.addEventListener("beforeunload", (e) => {
  if (document.querySelector('[data-unsaved="true"]')) {
    e.preventDefault();
    e.returnValue = true;
  }
});
function show(value: unknown): string {
  if (typeof value === "boolean") return t(value ? "yes" : "no");
  if (Array.isArray(value)) return value.join(", ") || "—";
  return String(value ?? "") || "—";
}
// Treat unordered form groups (such as delivery targets) as atomic values.
// Untouched fields always come from the current server revision.
export function Merge<T extends object>({
  base,
  mine,
  latest,
  apply,
  labels = {},
  format,
}: {
  base: T;
  mine: T;
  latest: T;
  apply: (v: T) => void;
  labels?: Partial<Record<keyof T, MessageKey>>;
  format?: (k: keyof T, v: T) => string | undefined;
}) {
  const [remote, choose] = useState<(keyof T)[]>([]);
  const keys = (Object.keys(latest) as (keyof T)[]).filter(
    (k) => !same(latest[k], base[k]),
  );
  const conflicts = keys.filter(
    (k) => !same(mine[k], base[k]) && !same(mine[k], latest[k]),
  );
  function merge() {
    const out = { ...mine };
    for (const k of keys)
      if (!conflicts.includes(k) || remote.includes(k)) out[k] = latest[k];
    apply(out);
  }
  return (
    <div className="notice" role="alert">
      <b>{t("conflict")}</b>
      {keys.map((k) => (
        <div key={String(k)} className="diff">
          <b>{t(labels[k] ?? (String(k) as MessageKey))}</b>
          {(
            [
              ["original", base],
              ["mine", mine],
              ["current", latest],
            ] as const
          ).map(([label, v]) => (
            <div key={label}>
              <small>{t(label)}</small> {format?.(k, v) ?? show(v[k])}
            </div>
          ))}
          {conflicts.includes(k) && (
            <label className="row">
              <input
                type="checkbox"
                checked={remote.includes(k)}
                onChange={(e) =>
                  choose(
                    e.target.checked
                      ? [...remote, k]
                      : remote.filter((x) => x !== k),
                  )
                }
              />
              {t("reload")}
            </label>
          )}
        </div>
      ))}
      <div className="row wrap">
        <Button
          size="sm"
          variant="outline"
          type="button"
          onClick={() => apply(latest)}
        >
          {t("reload")}
        </Button>
        <Button type="button" size="sm" onClick={merge}>
          {t(conflicts.length && !remote.length ? "useDraft" : "merge")}
        </Button>
      </div>
    </div>
  );
}
export function Links({ value }: { value?: string }) {
  return (
    <>
      {(value ?? "")
        .split(/(https?:\/\/[^\s<>"'，。；、）]+[^\s<>"'，。；、）.,)\]])/gi)
        .map((part, i) =>
          i % 2 ? (
            <a
              className="external"
              href={part}
              key={i}
              target="_blank"
              rel="noopener noreferrer"
            >
              {part}
            </a>
          ) : (
            part
          ),
        )}
    </>
  );
}
export function Reference({ value }: { value: string }) {
  return value ? (
    <div className="row wrap">
      <pre>
        <Links value={value} />
      </pre>
      <button
        type="button"
        className="link"
        onClick={() =>
          void navigator.clipboard.writeText(value).then(
            () => toast.success(t("copied")),
            () => toast.error(t("server")),
          )
        }
      >
        {t("copyRef")}
      </button>
    </div>
  ) : null;
}
