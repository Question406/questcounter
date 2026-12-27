import { Plus } from "lucide-react";

import { useLocale, t, dueDate } from "@/locales/strings";
import { IconAction } from "@/shared/pages/DataPage";
import { capture } from "@/state/launcher";
import { setPlanningDay } from "@/state/navigation";

import {
  kinds,
  type CalendarEvent,
  eventTime,
  openEvent,
} from "./calendarEvents";

export function CalendarAgenda({
  day,
  events,
  projects,
}: {
  day: string;
  events: CalendarEvent[];
  projects: ReadonlyMap<number, string>;
}) {
  const locale = useLocale();
  return (
    <section className="calAgenda">
      <div>
        <h2>{dueDate(day)}</h2>
        <span className="grow" />
        <IconAction
          label="quickAdd"
          click={() => {
            setPlanningDay(day);
            capture("");
          }}
        >
          <Plus />
        </IconAction>
      </div>
      {!events.length && <p>{t("calEmpty")}</p>}
      {events.map((e, i) => {
        const [label, Icon] = kinds[e.kind];
        return (
          <button key={i} data-kind={e.kind} onClick={() => openEvent(e)}>
            <span>
              <Icon />
              {eventTime(e, locale) || t(label)}
            </span>
            <strong className="truncate" data-status={e.status}>
              {e.title}
            </strong>
            <small className="truncate">{projects.get(e.projectId)}</small>
          </button>
        );
      })}
    </section>
  );
}
