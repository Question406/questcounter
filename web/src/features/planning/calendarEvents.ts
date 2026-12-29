import { CalendarCheck2, Bell, Flag, Clock3 } from "lucide-react";

import { go } from "@/state/navigation";

export const kinds = {
  planDate: ["planOn", CalendarCheck2],
  due: ["due", Flag],
  reviewDate: ["reviewDate", Clock3],
  reminder: ["calReminder", Bell],
} as const;
export type CalendarEvent = {
  projectId: number;
  planDate?: string;
  planEnd?: string;
  taskId?: number;
  ruleId?: number;
  title: string;
  status?: string;
  at?: number;
  kind: keyof typeof kinds;
  day: string;
};
export const eventTime = (e: CalendarEvent, locale: string) =>
  e.at
    ? new Date(e.at * 1000).toLocaleTimeString(locale, {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "";
export const openEvent = (e: CalendarEvent) =>
  e.taskId
    ? go({ projectId: e.projectId, taskId: e.taskId })
    : go({ projectId: e.projectId, view: "reminders", ruleId: e.ruleId });
