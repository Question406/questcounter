import { lazy, Suspense, useState } from "react";
import { ChevronRight, Folder, Plus, Search } from "lucide-react";

import type { AgendaSnapshot } from "@/api/snapshot";
import type { Project } from "@/domain/projects";
import { statuses } from "@/domain/tasks";
import { t } from "@/locales/strings";
import { go } from "@/state/navigation";
import { QuestMark } from "@/ui/brand";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { statusIcons } from "@/ui/statusIcons";

import type { Group } from "./Agenda";
import { ProjectMark } from "./ProjectMark";

const Agenda = lazy(() =>
  import("./Agenda").then((m) => ({ default: m.Agenda })),
);

function Progress({ p }: { p: Project }) {
  return (
    <div>
      <div className="bar" aria-hidden="true">
        {(["DONE", "IN_PROGRESS", "BLOCKED"] as const).map(
          (s) =>
            p.counts[s] > 0 && (
              <span
                key={s}
                className={s}
                style={{
                  width: ((p.counts[s] || 0) * 100) / (p.total || 1) + "%",
                }}
              />
            ),
        )}
      </div>
      <small>
        {p.counts.DONE || 0} / {p.total}
      </small>
    </div>
  );
}
export function Overview({
  data,
  create,
}: {
  data: AgendaSnapshot;
  create: () => void;
}) {
  const { projects } = data;
  const [search, setSearch] = useState("");
  const [group, choose] = useState<Group>("");
  const active = projects.filter((p) => p.status === "ACTIVE");
  const filtered = (group === "active" ? active : projects).filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div className="overview">
      <div className="row">
        <h1>{t("overview")}</h1>
        <span className="grow" />
        {projects.length > 0 && (
          <Button size="sm" onClick={create}>
            <Plus />
            {t("newProject")}
          </Button>
        )}
      </div>
      {!projects.length ? (
        <div className="welcome">
          <QuestMark size={132} />
          <h2>{t("empty")}</h2>
          <p className="muted">{t("intro")}</p>
          <Button onClick={create}>
            <Plus />
            {t("newProject")}
          </Button>
        </div>
      ) : (
        <>
          <div className="metrics">
            {(["active", ...statuses] as const).map((s) => {
              const Icon =
                s === "active"
                  ? Folder
                  : statusIcons[s as keyof typeof statusIcons];
              return (
                <button
                  key={s}
                  className="metric"
                  aria-pressed={group === s}
                  onClick={() => choose(group === s ? "" : s)}
                >
                  <div className="row">
                    <Icon className={s} />
                    {t(s)}
                  </div>
                  <b>
                    {s === "active"
                      ? active.length
                      : active.reduce(
                          (n, p) =>
                            n + (p.counts[s as keyof typeof p.counts] || 0),
                          0,
                        )}
                  </b>
                </button>
              );
            })}
          </div>
          <Suspense fallback={<div className="agenda" aria-busy="true" />}>
            <Agenda data={data} key={group} filter={group} choose={choose} />
          </Suspense>
          <div className="row">
            <h2>{t(group === "active" ? "active" : "overviewAll")}</h2>
            <span className="count">{filtered.length}</span>
            <span className="grow" />
            <div className="search">
              <Search />
              <Input
                aria-label={t("searchProject")}
                placeholder={t("searchProject")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="projectTable">
            <div className="tableHead">
              <span>{t("name")}</span>
              <span>{t("latest")}</span>
              <span>{t("progress")}</span>
              <span />
            </div>
            {!filtered.length && (
              <p className="empty-search">{t("noProjects")}</p>
            )}
            {filtered.map((p) => (
              <button
                key={p.id}
                className="projectRow"
                onClick={() => go({ projectId: p.id })}
              >
                <div className="row">
                  <ProjectMark project={p} />
                  <div className="min-w-0">
                    <b>{p.name}</b>
                    <small>
                      {p.status === "ARCHIVED"
                        ? t("ARCHIVED")
                        : p.description || "#" + p.id}
                    </small>
                  </div>
                </div>
                <div className="excerpt">
                  {p.latest ? (
                    <>
                      <small>{p.latest.title}</small>
                      <span>{p.latest.content}</span>
                    </>
                  ) : (
                    "—"
                  )}
                </div>
                <Progress p={p} />
                <ChevronRight className="muted" />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
