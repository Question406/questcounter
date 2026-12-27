import { ArrowUpRight, ChevronDown, History } from "lucide-react";

import { t, dueDate, stamp } from "@/locales/strings";
import { Markdown } from "@/shared/markdown/markdown";
import { PageStatus } from "@/shared/pages/PageStatus";
import { usePageQuery } from "@/shared/pages/usePageQuery";

import { labels, keys, type Experiment } from "./experiment";

export function Observation({ item: r }: { item: Experiment }) {
  return (
    <dl className="observation">
      {keys
        .filter((k) => r[k])
        .map((k) => (
          <div key={k}>
            <dt>{t(labels[k])}</dt>
            <dd>
              {k === "wandb" ? (
                <a
                  href={r.wandb}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link"
                >
                  {r.wandb}
                  <ArrowUpRight />
                </a>
              ) : (
                <Markdown value={r[k]} />
              )}
            </dd>
          </div>
        ))}
      {r.gpuHours != null && (
        <div>
          <dt>{t("expHours")}</dt>
          <dd>{r.gpuHours}</dd>
        </div>
      )}
    </dl>
  );
}

export function Revisions({ pid, id }: { pid: number; id: number }) {
  const page = usePageQuery<Experiment[]>(
    "projects/" + pid + "/experiments/" + id,
  );
  const { value } = page;
  return (
    <div>
      <PageStatus {...page} />
      {value?.slice(1).map((r) => (
        <details className="expSection" key={r.version}>
          <summary>
            <History />
            {t("expVersion", { version: r.version })} · {stamp(r.updatedAt)}
            <ChevronDown />
          </summary>
          <b>{r.title}</b> · {dueDate(r.day)}
          {r.sourceTaskId && " · #" + r.sourceTaskId}
          <Observation item={r} />
        </details>
      ))}
      {value?.length === 1 && <p className="labHint">{t("none")}</p>}
    </div>
  );
}
