import { CalendarRange, Flag, ListChecks, Plus, Inbox } from "lucide-react";
import type { ProjectInfo } from "@/domain/projects";
import { ProjectName } from "@/features/projects/ProjectMark";
import { resolveMark } from "@/features/projects/appearance";
import { go } from "@/state/navigation";
import { t, dueDate, weekdays } from "@/locales/strings";
import { CalendarCard, useCalendar } from "./CalendarCard";
import { covers, pack, type Item, type Slot } from "./calendarLayout";

type BoardProps = { dates: string[]; items: Item[]; date: string };
const sections = ["calMulti", "calDaily", "calAlerts"] as const;
const sectionIcons = {
  calMulti: CalendarRange,
  calDaily: ListChecks,
  calAlerts: Flag,
};
function group(item: Item) {
  return item.kind !== "planDate"
    ? "calAlerts"
    : item.start === item.end
      ? "calDaily"
      : "calMulti";
}
function Section({
  name,
  count,
  addOn,
  children,
}: {
  children?: React.ReactNode;
  name: (typeof sections)[number];
  count: number;
  addOn?: string;
}) {
  const Icon = sectionIcons[name];
  const { add } = useCalendar();
  return (
    <div className="calSection">
      <h2>
        <Icon />
        {t(name)}
        <span>{count}</span>
      </h2>
      {children}
      {addOn && (
        <button
          type="button"
          aria-label={t("calAdd", { date: dueDate(addOn) })}
          onClick={() => add(addOn)}
        >
          <Plus />
        </button>
      )}
    </div>
  );
}
function Head({ dates, date }: { dates: string[]; date: string }) {
  const labels = weekdays();
  const { today, select, highlight } = useCalendar();
  return (
    <div className="calGrid calDates">
      {dates.map((d, i) => (
        <button
          key={d}
          className="calDate"
          data-drop={d}
          data-target={highlight(d)}
          aria-current={today === d ? "date" : undefined}
          aria-pressed={d === date}
          aria-label={dueDate(d)}
          onClick={() => select(d)}
        >
          <span>{labels[(i + 1) % 7]}</span>
          <b>{Number(d.slice(-2))}</b>
        </button>
      ))}
    </div>
  );
}
function Backdrop({ dates, date }: { dates: string[]; date: string }) {
  const { highlight } = useCalendar();
  return (
    <div className="calGrid calBackdrop" aria-hidden="true">
      {dates.map((d) => (
        <div
          key={d}
          data-selected={date === d}
          data-drop={d}
          data-target={highlight(d)}
        />
      ))}
    </div>
  );
}
function Bars({
  slots,
  dates,
  form,
}: {
  slots: Slot[];
  dates: string[];
  form: "compact" | "span";
}) {
  return (
    <>
      {slots.map(({ item, column, width, row }, i) => (
        <CalendarCard
          item={item}
          key={i}
          form={form}
          style={{
            gridColumn: column + 1 + " / span " + width,
            gridRow: row + 1,
          }}
          resize={item.end <= dates[6]!}
        />
      ))}
    </>
  );
}
export function Week({
  dates,
  items,
  date,
  doneToggle,
}: BoardProps & { doneToggle: React.ReactNode }) {
  const { add, highlight } = useCalendar();
  return (
    <div className="calWeek">
      <Head dates={dates} date={date} />
      {sections.map((name) => {
        const rows = items.filter((x) => group(x) === name);

        return (
          <section key={name} className={"calBand " + name}>
            <Section name={name} count={rows.length}>
              {name === "calDaily" && doneToggle}
            </Section>
            <div className="calGrid calLane" data-week={dates[0]}>
              <Backdrop dates={dates} date={date} />
              {!rows.length && name !== "calDaily" ? (
                <p className="calBlank">
                  {t(name === "calMulti" ? "calNoSpan" : "calNoAlert")}
                </p>
              ) : name === "calMulti" ? (
                <Bars slots={pack(rows, dates)} dates={dates} form="span" />
              ) : (
                dates.map((d) => {
                  const entries = rows.filter((x) => x.start === d);
                  return (
                    <div
                      className="calColumn"
                      key={d}
                      data-drop={d}
                      data-target={highlight(d)}
                    >
                      {entries.map((item, i) => (
                        <CalendarCard
                          item={item}
                          key={i}
                          form="daily"
                          resize={name === "calDaily"}
                        />
                      ))}
                      {name === "calDaily" && (
                        <button
                          className="calEmptyAdd"
                          onClick={() => add(d)}
                          title={t("calAdd", { date: dueDate(d) })}
                          aria-label={t("calAdd", { date: dueDate(d) })}
                        >
                          <Plus />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
export function CalendarAgenda({ date, items, dates }: BoardProps) {
  const rows = items.filter((x) => covers(x, date));
  const { highlight, choose } = useCalendar();
  return (
    <>
      {dates.length > 0 && <Head dates={dates} date={date} />}
      <div className="calAgenda" data-drop={date} data-target={highlight(date)}>
        <h2>{dueDate(date)}</h2>
        {(["calDaily", "calMulti", "calAlerts"] as const).map((name) => {
          const visible = rows.filter((x) => group(x) === name);
          if (!visible.length && name !== "calDaily") return null;
          return (
            <section key={name}>
              <Section
                name={name}
                count={visible.length}
                addOn={name === "calDaily" ? date : undefined}
              />
              {visible.map((item, i) => (
                <CalendarCard item={item} form="list" key={i} />
              ))}
            </section>
          );
        })}
        {!rows.length && <p>{t("calEmpty")}</p>}
        {choose && !rows.some((item) => item.kind === "planDate") && (
          <button className="calChoose" onClick={choose}>
            <Inbox />
            {t("calExpand")}
          </button>
        )}
      </div>
    </>
  );
}
export function Month({
  dates,
  items,
  date,
  compact,
}: { compact: boolean } & BoardProps) {
  const { select, today, highlight } = useCalendar();
  const labels = weekdays();
  return (
    <div className="calMonth">
      <div className="calGrid calWeekdays">
        {dates.slice(0, 7).map((d, i) => (
          <span key={d}>{labels[(i + 1) % 7]}</span>
        ))}
      </div>
      {Array.from({ length: dates.length / 7 }, (_, i) => {
        const week = dates.slice(i * 7, i * 7 + 7);
        const slots = pack(items, week, true);
        return (
          <div
            className="calGrid calMonthRow"
            key={week[0]}
            data-week={week[0]}
          >
            {week.map((d, j) => {
              const dayItems = slots.filter(
                (s) => s.column <= j && s.column + s.width > j,
              );
              const hidden = dayItems.filter((s) => s.row >= 3).length;
              return (
                <button
                  key={d}
                  className="calCell"
                  style={{ gridColumn: j + 1, gridRow: 1 }}
                  data-other={date.slice(0, 7) !== d.slice(0, 7)}
                  aria-current={today === d ? "date" : undefined}
                  aria-pressed={date === d}
                  aria-label={dueDate(d)}
                  data-drop={d}
                  data-target={highlight(d)}
                  onClick={() => select(d)}
                >
                  <b>{+d.slice(-2)}</b>
                  {compact ? (
                    <span className="calDots">
                      {dayItems.slice(0, 4).map(({ item }, k) => (
                        <i
                          key={k}
                          data-kind={item.kind}
                          style={{
                            background: resolveMark(item.project).color,
                          }}
                        />
                      ))}
                    </span>
                  ) : (
                    hidden > 0 && (
                      <span className="calMore">
                        {t("calMore", { count: hidden })}
                      </span>
                    )
                  )}
                </button>
              );
            })}
            {!compact && (
              <div className="calGrid calMonthCards">
                <Bars
                  slots={slots.filter((s) => s.row < 3)}
                  dates={week}
                  form="compact"
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
export function Timeline({
  dates,
  items,
  date,
  projects,
}: BoardProps & { projects: ProjectInfo[] }) {
  return (
    <div className="calTimeline">
      <div className="calTrack calTrackHeader">
        <b>{t("projects")}</b>
        <Head dates={dates} date={date} />
      </div>
      {projects.map((project) => {
        const slots = pack(
          items.filter((x) => x.projectId === project.id),
          dates,
        );
        return (
          <div className="calTrack" key={project.id}>
            <button
              className="calTrackName"
              onClick={() => go({ projectId: project.id })}
            >
              <ProjectName project={project} />
            </button>
            <div className="calGrid calLane" data-week={dates[0]}>
              <Backdrop dates={dates} date={date} />
              <Bars slots={slots} dates={dates} form="compact" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
