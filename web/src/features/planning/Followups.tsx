import { useState } from "react";
import { Bell, Check, MessagesSquare, Pencil } from "lucide-react";

import type { Followup } from "@/domain/tasks";
import { localDate, plus } from "@/lib/dates";
import { t } from "@/locales/strings";
import { Modal, Actions } from "@/shared/editing/fields";
import { call, alreadyReported } from "@/state/mutations";
import { useApp } from "@/state/store";
import { Button } from "@/ui/button";
import { DateField } from "@/ui/calendar";
import { Input } from "@/ui/input";
import { TimeField } from "@/ui/time";

import { ActionIcon } from "./ActionIcon";

export function FollowEditor({
  taskId,
  version,
  initial,
  close,
}: {
  taskId: number;
  version: number;
  initial?: Followup;
  close: () => void;
}) {
  const [base] = useState(version);
  const [person, contact] = useState(initial?.person ?? "");
  const [subject, describe] = useState(initial?.subject ?? "");
  const [day, choose] = useState(
    initial?.firstAt.slice(0, 10) ?? plus(localDate().slice(0, 10), 1),
  );
  const [time, schedule] = useState(initial?.firstAt.slice(11) ?? "09:00");
  const zone =
    initial?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const changed =
    person !== (initial?.person ?? "") ||
    subject !== (initial?.subject ?? "") ||
    (day + "T" + time !== initial?.firstAt && !!initial);
  return (
    <Modal
      title={t(initial ? "followChange" : "followAdd")}
      icon={<MessagesSquare />}
      close={close}
    >
      <form
        className="followForm"
        data-unsaved={changed}
        onSubmit={(e) => {
          e.preventDefault();
          void call("save_followup", {
            taskId,
            expectedVersion: base,
            ruleId: initial?.ruleId,
            person: person.trim(),
            title: subject.trim(),
            firstAt: day + "T" + time,
            timezone: zone,
          })
            .then(close)
            .catch(alreadyReported);
        }}
      >
        <Input
          autoFocus
          required
          maxLength={60}
          aria-label={t("followPerson")}
          placeholder={t("followPerson")}
          value={person}
          onChange={(e) => contact(e.target.value)}
        />
        <Input
          required
          maxLength={130}
          aria-label={t("followWhat")}
          placeholder={t("followWhat")}
          value={subject}
          onChange={(e) => describe(e.target.value)}
        />
        <div className="properties">
          <DateField
            property
            required
            name="followOn"
            value={day}
            onChange={choose}
          />
          <TimeField name="followAt" value={time} onChange={schedule} />
        </div>
        <small className="followNote">
          <Bell />
          {zone} · {t("followNote")}
        </small>
        <Actions
          close={close}
          disabled={
            !day ||
            !time ||
            !subject.trim() ||
            !person.trim() ||
            (!!initial && !changed)
          }
        />
      </form>
    </Modal>
  );
}
export function FollowActions({ item }: { item: Followup }) {
  const [show, edit] = useState(false);
  const busy = useApp((s) => s.pending);
  return (
    <div className="row followButtons">
      <ActionIcon label="followChange" click={() => edit(true)}>
        <Pencil />
      </ActionIcon>
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() =>
          void call("resolve_followup", {
            taskId: item.taskId,
            ruleId: item.ruleId,
            expectedVersion: item.version,
          }).catch(alreadyReported)
        }
      >
        <Check />
        {t("followDone")}
      </Button>
      {show && (
        <FollowEditor
          taskId={item.taskId}
          version={item.version}
          initial={item}
          close={() => edit(false)}
        />
      )}
    </div>
  );
}
