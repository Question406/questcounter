import { toast } from "sonner";

import { t } from "@/locales/strings";

export async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(t("labCopied"));
  } catch {
    toast.error(t("labCopyFailed"));
  }
}
