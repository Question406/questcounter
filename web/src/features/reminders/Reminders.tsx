import { useState, useEffect } from "react";
import { ListFilter, Plus, Settings2 } from "lucide-react";

import { allTasks } from "@/domain/board";
import { t } from "@/locales/strings";
import { startReminder, useLauncher } from "@/state/launcher";
import { useProject } from "@/state/project";
import { useApp } from "@/state/store";
import { Button } from "@/ui/button";
import { Choice } from "@/ui/choice";
import { Toggle } from "@/ui/toggle";

import { ChannelSettings } from "./ChannelSettings";
import { DeliveryHistory } from "./DeliveryHistory";
import { RuleCard, type RuleEdit } from "./RuleCard";
import { RuleForm } from "./RuleForm";

export function Reminders() {
  const {
    board,
    reminders: { rules, deliveries },
  } = useProject();
  const taskIds = new Set(allTasks(board).map((task) => task.id));
  const pending = new Map<number, number>();
  for (const { ruleId, status } of deliveries) {
    if (status === "pending" || status === "sending")
      pending.set(ruleId, (pending.get(ruleId) ?? 0) + 1);
  }
  const ruleId = useApp((s) => s.ruleId);
  const [editing, edit] = useState<RuleEdit>();
  const [settings, manage] = useState(false),
    [archive, show] = useState(
      () => !!rules.find((r) => r.id === ruleId)?.archived,
    );
  const [filter, select] = useState(() => ruleId || 0);
  const active = board.status === "ACTIVE";
  const launch = useLauncher((s) => s.reminder);
  useEffect(() => {
    if (launch && launch === board.id) {
      startReminder(0);
      if (active) edit({});
    }
  }, [launch, board.id, active]);
  function selectRule(id: number) {
    select(id);
    if (id) show(!!rules.find((r) => r.id === id)?.archived);
  }
  const list = rules.filter(
    (r) => !!r.archived === archive && (!filter || filter === r.id),
  );
  return (
    <div className="records">
      <div className="row wrap">
        <h2>{t("rules")}</h2>
        <span className="count">{list.length}</span>
        <span className="grow" />
        {active && (
          <>
            <Button size="sm" variant="outline" onClick={() => manage(true)}>
              <Settings2 />
              {t("channelSettings")}
            </Button>
            <Button size="sm" onClick={() => edit({})}>
              <Plus />
              {t("addRule")}
            </Button>
          </>
        )}
      </div>
      <div className="row wrap">
        <Choice
          name="ruleFilter"
          labeled={false}
          compact
          value={String(filter)}
          icon={<ListFilter />}
          search="findOption"
          options={[
            { value: "0", label: t("allRules") },
            ...rules.map((r) => ({
              value: String(r.id),
              label: "#" + r.id + " · " + r.spec.title,
            })),
          ]}
          onChange={(v) => selectRule(+v)}
        />
        <Toggle
          label="ARCHIVED"
          checked={archive}
          onChange={(v) => {
            show(v);
            select(0);
          }}
        />
      </div>
      {!list.length && <p className="muted">{t("none")}</p>}
      {list.map((rule) => (
        <RuleCard
          key={rule.id}
          rule={rule}
          taskIds={taskIds}
          edit={edit}
          waiting={pending.get(rule.id) ?? 0}
        />
      ))}
      <DeliveryHistory filter={filter} select={selectRule} />
      {editing && <RuleForm {...editing} close={() => edit(undefined)} />}
      {settings && <ChannelSettings close={() => manage(false)} />}
    </div>
  );
}
