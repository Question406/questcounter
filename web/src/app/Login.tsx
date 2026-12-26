import { toast } from "sonner";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { t } from "@/locales/strings";
import { connect } from "@/state/connection";
import { Wordmark } from "@/ui/brand";
import { Appearance } from "./Appearance";

export function Login() {
  return (
    <form
      className="login"
      onSubmit={async (e) => {
        e.preventDefault();
        const token = new FormData(e.currentTarget).get("token");
        const res = await fetch("/api/session", {
          method: "POST",
          headers: { Authorization: "Bearer " + token, "X-Tracker": "1" },
        }).catch(() => null);
        if (res?.ok) connect();
        else toast.error(t(res?.status === 401 ? "invalidToken" : "server"));
      }}
    >
      <div className="row controls">
        <Appearance />
      </div>
      <Wordmark />
      <Input
        aria-label={t("auth")}
        type="password"
        name="token"
        required
        placeholder={t("auth")}
      />
      <Button>{t("login")}</Button>
    </form>
  );
}
