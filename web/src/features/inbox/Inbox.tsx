import { DesktopSettings } from "./DesktopSettings";
import { call } from "@/state/mutations";
import { ArrowRight, Bell } from "lucide-react";
import { useState } from "react";
import { Button } from "@/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/ui/sheet";
import { ignore } from "@/shared/editing/fields";
import { t, stamp } from "@/locales/strings";
import { go } from "@/state/navigation";
import { useApp } from "@/state/store";

export function Inbox() {
  const data = useApp((s) => s.data);
  const [inbox, setInbox] = useState(false),
    [history, showHistory] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        className="relative"
        aria-label={t("inbox")}
        onClick={() => {
          showHistory(false);
          setInbox(true);
        }}
      >
        <Bell />
        {!!data?.inbox.length && <span className="dot" />}
      </Button>
      <Sheet open={inbox} onOpenChange={setInbox}>
        <SheetContent aria-describedby={undefined} className="details">
          <SheetTitle>{t("inbox")}</SheetTitle>
          <DesktopSettings />
          <div className="row wrap">
            <Button
              size="sm"
              variant={history ? "outline" : "default"}
              onClick={() => showHistory(false)}
            >
              {t("unread")} · {data?.inbox.length}
            </Button>
            <Button
              size="sm"
              variant={!history ? "outline" : "default"}
              onClick={() => showHistory(true)}
            >
              {t("readHistory")}
            </Button>
            {!history && !!data?.inbox.length && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  void call("read_all", {
                    deliveryIds: data.inbox.map((i) => i.id),
                  }).catch(ignore)
                }
              >
                {t("readAll")}
              </Button>
            )}
          </div>
          {!data?.[history ? "seen" : "inbox"]?.length && (
            <p className="muted">{t("none")}</p>
          )}
          {data?.[history ? "seen" : "inbox"].map((d) => (
            <div className="record" key={d.id}>
              <small>
                {stamp(d.due)} ·{" "}
                {data.projects.find((p) => p.id === d.projectId)?.name}
              </small>
              <h3>{d.title}</h3>
              <div className="row wrap">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setInbox(false);
                    go({
                      projectId: d.projectId,
                      taskId: d.taskId || 0,
                      view: d.taskId ? "board" : "reminders",
                      ruleId: d.taskId ? 0 : d.ruleId,
                    });
                  }}
                >
                  {t(d.taskId ? "viewTask" : "reminders")}
                  <ArrowRight />
                </Button>
                {!history && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void call("snooze", {
                          deliveryId: d.id,
                          minutes: 15,
                        }).catch(ignore)
                      }
                    >
                      {t("snooze")}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() =>
                        void call("read_delivery", {
                          projectId: d.projectId,
                          deliveryId: d.id,
                        }).catch(ignore)
                      }
                    >
                      {t("read")}
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </SheetContent>
      </Sheet>
    </>
  );
}
