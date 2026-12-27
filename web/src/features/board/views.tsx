import { useState } from "react";
import {
  ArrowDownWideNarrow,
  Bookmark,
  Plus,
  Pencil,
  Trash2,
  X,
  Check,
} from "lucide-react";
import { Popover } from "radix-ui";
import { useApp, set } from "@/state/store";
import { call } from "@/state/mutations";
import { type SavedView, type Board, type Filters } from "@/domain/board";
import { type Task } from "@/domain/tasks";
import { t } from "@/locales/strings";
import { Choice } from "@/ui/choices";
import { Input } from "@/ui/input";
import "./views.css";
export function sortCards(list: Task[], sort: string) {
  list.sort((a, b) => {
    if (sort === "priority") return a.sortOrder - b.sortOrder;
    if (sort === "recent") return b.id - a.id;
    if (sort === "title")
      return a.title.localeCompare(b.title, undefined, { numeric: true });
    const key = sort === "due" ? "due" : "planDate";
    return (a[key] || "~") < (b[key] || "~")
      ? -1
      : (a[key] || "~") > (b[key] || "~")
        ? 1
        : 0;
  });
}
export function viewName(board: Board, f: Filters) {
  return board.views.find((v) =>
    Object.entries(JSON.parse(v.filter)).every(
      ([key, value]) => (value || "") === (f[key as keyof Filters] || ""),
    ),
  )?.name;
}
export function SavedViews({ board }: { board: Board }) {
  const filter = useApp((s) => s.filter);
  const pending = useApp((s) => s.pending);
  const [editor, edit] = useState<{ base?: SavedView; name: string }>();
  const active = viewName(board, filter),
    writable = board.status === "ACTIVE";
  async function save() {
    if (!editor) return;
    await call("save_view", {
      projectId: board.id,
      name: editor.name,
      view: filter,
      viewId: editor.base?.id,
      expectedVersion: editor.base?.version,
    });
    edit(undefined);
  }
  return (
    <>
      <Choice
        name="viewSort"
        property
        icon={<ArrowDownWideNarrow />}
        value={filter.sort || ""}
        onChange={(sort) => set({ filter: { ...filter, sort } })}
        options={[
          { value: "", label: t("viewManual") },
          { value: "due", label: t("due") },
          { value: "planDate", label: t("planOn") },
          { value: "title", label: t("title") },
          { value: "recent", label: t("viewRecent") },
          { value: "priority", label: t("viewPriority") },
        ]}
      />
      <section className="savedList" aria-label={t("savedViews")}>
        {board.views.length > 0 && <p>{t("savedViews")}</p>}
        {board.views.map((v) => (
          <div key={v.id}>
            <Popover.Close asChild>
              <button
                type="button"
                aria-pressed={v.name === active}
                onClick={() => set({ filter: JSON.parse(v.filter) })}
              >
                <Bookmark />
                <span className="truncate">{v.name}</span>
                {v.name === active && <Check />}
              </button>
            </Popover.Close>
            {writable && (
              <>
                <button
                  type="button"
                  title={t("viewEdit", { name: v.name })}
                  onClick={() => edit({ base: v, name: v.name })}
                >
                  <Pencil />
                </button>
                <button
                  type="button"
                  disabled={pending}
                  title={t("viewRemove", { name: v.name })}
                  onClick={() =>
                    void call("delete_view", {
                      projectId: board.id,
                      viewId: v.id,
                      expectedVersion: v.version,
                    })
                      .then(() => edit(undefined))
                      .catch(() => {})
                  }
                >
                  <Trash2 />
                </button>
              </>
            )}
          </div>
        ))}
        {writable &&
          (editor ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save().catch(() => {});
              }}
            >
              <label>{t("viewSaveHint")}</label>
              <Input
                autoFocus
                aria-label={t("viewName")}
                placeholder={t("viewName")}
                value={editor.name}
                maxLength={60}
                onChange={(e) => edit({ ...editor, name: e.target.value })}
              />
              <button
                type="button"
                aria-label={t("cancel")}
                onClick={() => edit(undefined)}
              >
                <X />
              </button>
              <button
                disabled={pending || !editor.name.trim()}
                type="submit"
                aria-label={t(editor.base ? "viewUpdate" : "saveView")}
              >
                <Check />
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="saveAs"
              onClick={() => edit({ name: "" })}
            >
              <Plus />
              {t("saveView")}
            </button>
          ))}
      </section>
    </>
  );
}
