import { useState } from "react";
import { toast } from "sonner";

import type { ProjectInfo } from "@/domain/projects";
import { t } from "@/locales/strings";
import { DraftBanner } from "@/shared/editing/DraftBanner";
import { Modal, Field, Actions } from "@/shared/editing/fields";
import { Merge } from "@/shared/editing/Merge";
import { useDraft } from "@/shared/editing/useDraft";
import { MarkdownInput } from "@/shared/markdown/markdown";
import { call, alreadyReported } from "@/state/mutations";
import { go } from "@/state/navigation";
import { useFormCommand } from "@/state/useFormCommand";
import { Input } from "@/ui/input";

import { AppearancePicker, iconLabel } from "./AppearancePicker";
import { ProjectMark } from "./ProjectMark";

function overrides(project?: ProjectInfo) {
  return { icon: project?.icon ?? "", color: project?.color ?? "" };
}

export function ProjectForm({
  project,
  close,
}: {
  project?: ProjectInfo;
  close: () => void;
}) {
  const submit = useFormCommand();
  const [original, remember] = useState(project);
  const [base, setBase] = useState(project?.version),
    [name, setName] = useState(project?.name || ""),
    [desc, setDesc] = useState(project?.description || "");
  const [icon, setIcon] = useState(project?.icon ?? "");
  const [color, setColor] = useState(project?.color ?? "");
  const preview = { name, icon, color };
  const initial = overrides(original);
  const stale = base !== project?.version;
  const cloud = useDraft(
    "project:" + (project?.id ?? 0),
    {
      name: original?.name ?? "",
      desc: original?.description ?? "",
      ...initial,
    },
    { name, desc, icon, color },
    (v) => {
      setName(v.name);
      setDesc(v.desc);
      setIcon(v.icon);
      setColor(v.color);
    },
    base,
    initial,
  );
  async function save() {
    const p = await submit(project ? "update_project" : "create_project", {
      projectId: project?.id,
      version: base,
      ...preview,
      description: desc,
    });
    cloud.done();
    close();
    if (!project) go({ projectId: p.id });
    toast.success(t("saved"), { id: "saved", duration: 1400 });
  }
  return (
    <Modal title={t(project ? "editProject" : "newProject")} close={close}>
      <form
        data-unsaved={!cloud.synced && !!cloud.body}
        onSubmit={(e) => {
          e.preventDefault();
          void save().catch(alreadyReported);
        }}
      >
        <DraftBanner {...cloud} />
        <div className="projectNameField">
          <ProjectMark project={preview} />
          <Field label="name">
            <Input
              required
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        </div>
        <AppearancePicker
          project={preview}
          onIcon={setIcon}
          onColor={setColor}
        />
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
              ...initial,
              name: original?.name || "",
              description: original?.description || "",
            }}
            mine={{ ...preview, description: desc }}
            labels={{ icon: "projectIcon", color: "projectColor" }}
            format={(k, v) =>
              k === "icon"
                ? iconLabel(v.icon)
                : k === "color"
                  ? v.color || t("matchByName")
                  : undefined
            }
            latest={{
              ...overrides(project),
              name: project.name,
              description: project.description || "",
            }}
            apply={(v) => {
              setBase(project.version);
              remember(project);
              setName(v.name);
              setDesc(v.description);
              setIcon(v.icon);
              setColor(v.color);
            }}
          />
        )}
        {project && (
          <button
            type="button"
            className="link archiveAction"
            disabled={stale || !!cloud.body}
            onClick={() => {
              if (confirm(t("archiveWarn")))
                void call("project_state", {
                  projectId: project.id,
                  version: project.version,
                  status: "ARCHIVED",
                })
                  .then(close)
                  .catch(alreadyReported);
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
