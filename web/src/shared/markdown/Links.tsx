import { toast } from "sonner";

import { t } from "@/locales/strings";

export function Links({ value }: { value?: string }) {
  return (
    <>
      {(value ?? "")
        .split(/(https?:\/\/[^\s<>"'，。；、）]+[^\s<>"'，。；、）.,)\]])/gi)
        .map((part, i) =>
          i % 2 ? (
            <a
              className="external"
              href={part}
              key={i}
              target="_blank"
              rel="noopener noreferrer"
            >
              {part}
            </a>
          ) : (
            part
          ),
        )}
    </>
  );
}
export function Reference({ value }: { value: string }) {
  return value ? (
    <div className="row wrap">
      <pre>
        <Links value={value} />
      </pre>
      <button
        type="button"
        className="link"
        onClick={() =>
          void navigator.clipboard.writeText(value).then(
            () => toast.success(t("copied")),
            () => toast.error(t("server")),
          )
        }
      >
        {t("copyRef")}
      </button>
    </div>
  ) : null;
}
