import { useDraft } from "@/shared/editing/useDraft";
import { DraftBanner } from "@/shared/editing/DraftBanner";
import { Merge } from "@/shared/editing/Merge";
import { useCreate } from "@/state/useCreate";
import { useState } from "react";
import { toast } from "sonner";
import { Input } from "@/ui/input";
import { MarkdownInput } from "@/shared/markdown/markdown";
import { type ProjectInfo } from "@/domain/projects";
import { call } from "@/state/mutations";
import { go } from "@/state/navigation";
import { t } from "@/locales/strings";
import { Modal, Field, Actions, ignore } from "@/shared/editing/fields";

export function ProjectForm({
  project,
  close,
}: {
  project?: ProjectInfo;
  close: () => void;
}) {
  const create = useCreate();
  const [original, remember] = useState(project);
  const [base, setBase] = useState(project?.version),
    [name, setName] = useState(project?.name || ""),
    [desc, setDesc] = useState(project?.description || "");
  const stale = base !== project?.version;
  const cloud = useDraft(
    "project:" + (project?.id ?? 0),
    { name: original?.name ?? "", desc: original?.description ?? "" },
    { name, desc },
    (v) => {
      setName(v.name);
      setDesc(v.desc);
    },
    base,
  );
  async function save() {
    const p = await (project ? call : create)(
      project ? "update_project" : "create_project",
      {
        projectId: project?.id,
        version: base,
        name,
        description: desc,
      },
    );
    cloud.done();
    close();
    if (!project) go({ projectId: p.id });
    toast.success(t("saved"), { id: "saved", duration: 1400 });
  }
  return (
    <Modal title={t(project ? "editProject" : "newProject")} close={close}>
      <form
        data-unsaved={
          !cloud.synced &&
          (name !== (original?.name ?? "") ||
            desc !== (original?.description ?? ""))
        }
        onSubmit={(e) => {
          e.preventDefault();
          void save().catch(ignore);
        }}
      >
        <DraftBanner {...cloud} />
        <Field label="name">
          <Input
            required
            maxLength={200}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="goal">
          <MarkdownInput
            rows={5}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
        </Field>
        {stale && project && (
          <Merge
            key={project.version}
            base={{
              name: original?.name || "",
              description: original?.description || "",
            }}
            mine={{ name, description: desc }}
            latest={{
              name: project.name,
              description: project.description || "",
            }}
            apply={(v) => {
              setBase(project.version);
              remember(project);
              setName(v.name);
              setDesc(v.description);
            }}
          />
        )}
        {project && (
          <button
            type="button"
            className="link archiveAction"
            disabled={
              stale ||
              name !== project.name ||
              desc !== (project.description || "")
            }
            onClick={() => {
              if (confirm(t("archiveWarn")))
                void call("project_state", {
                  projectId: project.id,
                  version: project.version,
                  status: "ARCHIVED",
                })
                  .then(close)
                  .catch(ignore);
            }}
          >
            {t("archiveProject")}
          </button>
        )}
        <Actions
          close={close}
          disabled={stale || !name.trim()}
          submit={project ? "save" : "create"}
        />
      </form>
    </Modal>
  );
}
