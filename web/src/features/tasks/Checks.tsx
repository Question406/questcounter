import { Check, X, Minus } from "lucide-react";

import { t } from "@/locales/strings";
import { Field } from "@/shared/editing/fields";
import { Input } from "@/ui/input";

export const emptyCheck = { name: "", result: "PASSED", detail: "" };
export type CheckRow = typeof emptyCheck;
export function Checks({
  items,
  set,
  stage,
}: {
  items: CheckRow[];
  set: (a: CheckRow[]) => void;
  stage: boolean;
}) {
  return (
    <>
      {items.map((v, i) => {
        const update = (patch: Partial<CheckRow>) =>
          set(items.map((item, j) => (i === j ? { ...v, ...patch } : item)));
        return (
          <div className="checkRow" key={i}>
            <Field
              label={
                !stage && i === 0 && v.result === "PASSED"
                  ? "verification"
                  : "verifyItem"
              }
            >
              <Input
                value={v.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </Field>
            <div
              className="segments resultsChoice"
              role="group"
              aria-label={t("outcome")}
            >
              {(
                [
                  ["PASSED", Check],
                  ["FAILED", X],
                  ["NOT_RUN", Minus],
                ] as const
              )
                .filter(([k]) => stage || k !== "FAILED")
                .map(([k, Icon]) => (
                  <button
                    type="button"
                    key={k}
                    data-result={k}
                    aria-pressed={v.result === k}
                    onClick={() => update({ result: k })}
                  >
                    <Icon />
                    {t(k)}
                  </button>
                ))}
            </div>
            <div className="row">
              <Input
                aria-label={t("verifyReason")}
                placeholder={t("verifyReason")}
                value={v.detail}
                onChange={(e) => update({ detail: e.target.value })}
              />
              {items.length > 1 && (
                <button
                  type="button"
                  className="link"
                  onClick={() => set(items.filter((_, j) => i !== j))}
                >
                  {t("remove")}
                </button>
              )}
            </div>
          </div>
        );
      })}
      <button
        className="link"
        type="button"
        onClick={() => set([...items, { ...emptyCheck }])}
      >
        ＋ {t("addCheck")}
      </button>
    </>
  );
}
