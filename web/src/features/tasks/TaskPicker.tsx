import { useState } from "react";
import { Search, CircleDashed, GitBranch } from "lucide-react";
import { Picker, Property } from "@/ui/property";
import { Choice } from "@/ui/choices";
import { Input } from "@/ui/input";
import { t } from "@/locales/strings";
import { type Task } from "@/domain/tasks";

type TaskSelection = {
  tasks: Task[];
  ids: number[];
  set: (ids: number[]) => void;
  exclude?: number;
};

export function TaskPicker(props: TaskSelection) {
  const { tasks, ids } = props;
  const titles = new Map(tasks.map((t) => [t.id, t.title]));
  const selected = ids.map((id) => "#" + id + " " + (titles.get(id) ?? ""));
  return (
    <Picker
      label="deps"
      panel="taskPanel"
      description={selected.join(", ") || t("noSelection")}
      trigger={
        <Property
          name="deps"
          icon={<GitBranch />}
          detail={ids.length > 1 ? "+" + (ids.length - 1) : undefined}
        >
          {selected[0] ?? t("noSelection")}
        </Property>
      }
    >
      {() => <TaskOptions {...props} />}
    </Picker>
  );
}

function TaskOptions({ tasks, ids, set, exclude }: TaskSelection) {
  const [search, find] = useState(""),
    [status, filter] = useState("");
  const loops = new Set([exclude]);
  if (exclude)
    for (let previous = -1; previous !== loops.size;) {
      previous = loops.size;
      for (const task of tasks)
        if (task.prerequisites.some((id) => loops.has(id))) loops.add(task.id);
    }
  const matches = tasks.filter(
    (task) =>
      (!status || task.status === status) &&
      ("#" + task.id + " " + task.title)
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <fieldset className="taskOptions">
      <legend className="sr-only">
        {t("deps")} <span>{ids.length}</span>
      </legend>
      <div className="row taskSearch">
        <div className="search">
          <Search />
          <Input
            autoComplete="off"
            placeholder={t("taskLookup")}
            aria-label={t("taskLookup")}
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        </div>
        <Choice
          name="status"
          compact
          labeled={false}
          value={status}
          onChange={filter}
          icon={<CircleDashed />}
          options={[
            { value: "", label: t("all") },
            ...Array.from(new Set(tasks.map((i) => i.status))).map((s) => ({
              value: s,
              label: t(s),
              icon: <i className={"stateDot " + s} />,
            })),
          ]}
        />
      </div>
      <div className="choices">
        {matches.map((i) => (
          <label key={i.id}>
            <input
              type="checkbox"
              disabled={loops.has(i.id)}
              checked={ids.includes(i.id)}
              onChange={(e) =>
                set(
                  e.target.checked
                    ? [...ids, i.id]
                    : ids.filter((id) => id !== i.id),
                )
              }
            />
            <span className="taskSummary">
              <span>
                <small>#{i.id}</small> {i.title}
              </span>
              {i.waitingFor.length > 0 && (
                <small>
                  {t("wait")} #{i.waitingFor.join(", #")}
                </small>
              )}
            </span>
            {loops.has(i.id) ? (
              <small>{t("cycle")}</small>
            ) : (
              <small className={"taskStatus " + i.status}>
                <i className={"stateDot " + i.status} />
                {t(i.status)}
              </small>
            )}
          </label>
        ))}
        {!matches.length && <small>{t("noMatches")}</small>}
      </div>
    </fieldset>
  );
}
