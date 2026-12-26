import { Suspense, lazy, useRef, useState, type ComponentProps } from "react";
import { Paperclip, CodeXml, Sigma, Eye, Pencil } from "lucide-react";
import { toast } from "sonner";
import { t, errorText } from "@/locales/strings";
import { Textarea } from "@/ui/textarea";
import "./markdown.css";

const Render = lazy(() => import("./renderMarkdown"));
export function Markdown({
  value,
  className = "",
}: {
  value?: string;
  className?: string;
}) {
  if (!value) return null;
  return (
    <div className={"markdown " + className}>
      <Suspense fallback={<pre>{value}</pre>}>
        <Render value={value} />
      </Suspense>
    </div>
  );
}
async function upload(file: File) {
  if (!file.size || file.size > 10 * 1024 * 1024) throw Error("fileLimit");
  const response = await fetch(
    "/api/attachments?" +
      new URLSearchParams({ name: file.name || "image.png" }),
    { method: "POST", headers: { "X-Tracker": "1" }, body: file },
  );
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  const name = String(data.name).replace(/[\[\]\\!_*\x60$]/g, "\\$&");
  return (data.image ? "!" : "") + "[" + name + "](" + data.url + ")";
}
export function MarkdownInput(props: ComponentProps<"textarea">) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [preview, toggle] = useState(false),
    [loading, wait] = useState(false);
  function insert(left: string, right = "", select = false) {
    const el = input.current;
    if (!el) return;
    const a = el.selectionStart,
      b = el.selectionEnd;
    const middle = select ? el.value.slice(a, b) : "";
    const text = left + middle + right;
    if (
      el.maxLength > 0 &&
      el.value.length + text.length - (b - a) > el.maxLength
    ) {
      toast.error(t("mdTooLong"));
      return;
    }
    el.focus();
    el.setRangeText(text, a, b, "end");
    if (select)
      el.setSelectionRange(a + left.length, a + left.length + middle.length);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  async function attach(files: File[]) {
    const el = input.current;
    if (!files.length || !el || loading) return;
    const { selectionStart: start, selectionEnd: end, value } = el;
    wait(true);
    el.setCustomValidity(t("mdUpload"));
    try {
      const links: string[] = [];
      for (const file of files) links.push(await upload(file));
      if (!el.isConnected) return;
      // A slow upload must never replace text typed while it was running.
      if (el.value === value) el.setSelectionRange(start, end);
      else el.setSelectionRange(el.value.length, el.value.length);
      insert(
        (el.selectionStart && el.value[el.selectionStart - 1] !== "\n"
          ? "\n"
          : "") +
          links.join("\n") +
          "\n",
      );
    } catch (e) {
      toast.error(errorText(e instanceof Error ? e.message : "server"));
    } finally {
      wait(false);
      el.setCustomValidity("");
    }
  }
  function choose() {
    const picker = document.createElement("input");
    picker.type = "file";
    picker.multiple = true;
    picker.onchange = () => void attach(Array.from(picker.files || []));
    picker.click();
  }
  return (
    <div
      className="mdEdit"
      data-preview={preview}
      data-unsaved={loading}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        toggle(false);
        void attach(Array.from(e.dataTransfer.files));
      }}
    >
      <Textarea
        {...props}
        ref={input}
        hidden={preview}
        onPaste={(e) => {
          if (e.clipboardData.files.length) {
            e.preventDefault();
            void attach(Array.from(e.clipboardData.files));
          }
        }}
      />
      {preview && (
        <Markdown className="mdPreview" value={String(props.value || "")} />
      )}
      <div className="mdTools">
        {!preview && (
          <>
            <button
              type="button"
              title={t("mdAttach")}
              aria-label={t("mdAttach")}
              disabled={loading}
              onClick={choose}
            >
              <Paperclip />
            </button>
            {loading && <span>{t("mdUpload")}</span>}
            <button
              type="button"
              title={t("mdCode")}
              aria-label={t("mdCode")}
              onClick={() =>
                insert("\n\x60\x60\x60\n", "\n\x60\x60\x60\n", true)
              }
            >
              <CodeXml />
            </button>
            <button
              type="button"
              title={t("mdMath")}
              aria-label={t("mdMath")}
              onClick={() => insert("$", "$", true)}
            >
              <Sigma />
            </button>
          </>
        )}
        <button
          type="button"
          aria-label={t(preview ? "mdWrite" : "mdPreview")}
          title={t(preview ? "mdWrite" : "mdPreview")}
          disabled={loading || !props.value}
          onClick={() => toggle(!preview)}
        >
          {preview ? <Pencil /> : <Eye />}
        </button>
      </div>
    </div>
  );
}
