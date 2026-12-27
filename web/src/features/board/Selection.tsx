import { createContext, useContext, useState, type ReactNode } from "react";
import { Check, SquareCheck } from "lucide-react";

import type { Task } from "@/domain/tasks";
import { t } from "@/locales/strings";
import { Button } from "@/ui/button";

export const Selection = createContext<{
  selected?: Task[];
  change: (items?: Task[]) => void;
}>({ change: () => {} });
export function SelectCards({ children }: { children: ReactNode }) {
  const [selected, change] = useState<Task[]>();
  return (
    <Selection.Provider value={{ selected, change }}>
      {children}
    </Selection.Provider>
  );
}
export function useSelectCard(task: Task) {
  const { selected, change } = useContext(Selection);
  const checked = !!selected?.some((x) => x.id === task.id);
  function toggle() {
    if (task.status === "DONE") return;
    change(
      checked
        ? selected?.filter((x) => x.id !== task.id)
        : [...(selected || []), task],
    );
  }
  return {
    selecting: !!selected,
    checked,
    toggle,
    mark: selected && task.status !== "DONE" && (
      <span className="batchMark">{checked && <Check />}</span>
    ),
  };
}
export function SelectButton() {
  const { change } = useContext(Selection);
  return (
    <Button
      size="icon-sm"
      variant="outline"
      title={t("batchMode")}
      aria-label={t("batchMode")}
      onClick={() => change([])}
    >
      <SquareCheck />
    </Button>
  );
}
