import { useEffect, useState } from "react";
import { CalendarClock, ChevronDown, X } from "lucide-react";
import { toast } from "sonner";
import { read } from "@/api/http";
import type { AgendaSnapshot, Snapshot } from "@/api/snapshot";
import type { Params } from "@/api/commands";
import { localDate, plus } from "@/lib/dates";
import { t } from "@/locales/strings";
import { call, undo, alreadyReported } from "@/state/mutations";
import { useUndo } from "@/state/undoTickets";
import { useApp } from "@/state/store";
import { Button } from "@/ui/button";
import { endOf, unfinished } from "./carry";
import { CarryReview } from "./CarryReview";
import "./carry.css";

const seenKey = "questcounter.carryDay";
const currentDay = () => localDate().slice(0, 10);

export default function CarryNotice({ data }: { data: Snapshot }) {
  const [day, setDay] = useState(currentDay);
  useEffect(() => {
    function tick() {
      setDay(currentDay());
    }
    const timer = window.setInterval(tick, 15000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return <Notice key={day} today={day} data={data} />;
}

type Review = { spread: boolean; snapshot: AgendaSnapshot };
function Notice({ today, data }: { today: string; data: Snapshot }) {
  const view = useApp((s) => s.view);
  const busy = useApp((s) => s.pending);
  const error = useApp((s) => s.error);
  const [expanded, expand] = useState(
    () => localStorage.getItem(seenKey) !== today,
  );
  const [extra, setExtra] = useState<AgendaSnapshot>();
  const [review, open] = useState<Review>();
  // Deep links to a project do not include the cross-project agenda.
  useEffect(() => {
    if (data.agenda || !expanded) return;
    const controller = new AbortController();
    void read<AgendaSnapshot>("snapshot", controller.signal)
      .then((s) => {
        if (!controller.signal.aborted) setExtra(s);
      })
      .catch(() => {
        if (!controller.signal.aborted) setExtra(undefined);
      });
    return () => controller.abort();
  }, [data, expanded]);
  const snapshot = data.agenda ? data : extra;
  const tasks = unfinished(snapshot?.agenda ?? [], today);
  const count = tasks.length;
  useEffect(() => {
    if (!count || !expanded || error) return;
    function shown() {
      if (!document.hidden && currentDay() === today)
        localStorage.setItem(seenKey, today);
    }
    shown();
    document.addEventListener("visibilitychange", shown);
    return () => document.removeEventListener("visibilitychange", shown);
  }, [count, expanded, error, today]);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === seenKey && event.newValue === today && !review)
        expand(false);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [today, review]);

  function save(plans: Params<"move_plans">["plans"]) {
    if (busy || !plans.length) return;
    if (today !== currentDay()) {
      toast.error(t("conflict"));
      return;
    }
    void call("move_plans", { plans })
      .then(({ undoKey }) => {
        open(undefined);
        expand(false);
        toast.success(t("carrySaved", { count: plans.length }), {
          id: "carry-result",
          action: undoKey
            ? {
                label: t("undo"),
                onClick: () => {
                  if (useUndo.getState().at(-1) === undoKey) void undo();
                  else toast.info(t("undoExpired"));
                },
              }
            : undefined,
        });
      })
      .catch(alreadyReported);
  }
  if (!snapshot || error || (!count && !review)) return null;
  if (!expanded) {
    if (view !== "today" && view !== "calendar") return null;
    return (
      <button className="carryMini" onClick={() => expand(true)}>
        <CalendarClock />
        {t("carryRemaining", { count })}
        <ChevronDown />
      </button>
    );
  }
  const yesterday = tasks.filter(
    (task) => endOf(task) === plus(today, -1),
  ).length;
  const older = count - yesterday;
  const planned = snapshot.agenda.filter(
    (x) =>
      x.status !== "DONE" &&
      x.planDate &&
      x.planDate <= today &&
      endOf(x) >= today,
  ).length;
  return (
    <>
      <section className="carryBar" aria-label={t("carryTitle")}>
        <div className="carryIntro">
          <span className="carryIcon">
            <CalendarClock />
          </span>
          <div>
            <strong>
              {yesterday
                ? t("carryYesterday", { count: yesterday })
                : t("carryRemaining", { count })}
            </strong>
            <small>
              {!!yesterday && !!older && t("carryOlder", { count: older })}
              {t("carryToday", { count: planned })}
            </small>
          </div>
        </div>
        <div className="carryBtns">
          <Button
            size="sm"
            disabled={busy || count > 200}
            title={count > 200 ? t("batchLimit") : t("carryAllHint", { count })}
            onClick={() =>
              save(
                tasks.map((task) => ({
                  taskId: task.id,
                  expectedVersion: task.version,
                  planDate: today,
                })),
              )
            }
          >
            {t("carryAll")}
            {!!older && !!yesterday && " (" + count + ")"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => open({ snapshot, spread: false })}
          >
            {t("carryPick")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => open({ snapshot, spread: true })}
          >
            {t("carrySpread")}
          </Button>
        </div>
        <Button
          size="icon-sm"
          className="carryClose"
          variant="ghost"
          title={t("carryDismiss")}
          aria-label={t("carryDismiss")}
          onClick={() => expand(false)}
        >
          <X />
        </Button>
      </section>
      {review && (
        <CarryReview
          {...review}
          today={today}
          latest={snapshot}
          save={save}
          close={() => {
            if (!busy) open(undefined);
          }}
        />
      )}
    </>
  );
}
