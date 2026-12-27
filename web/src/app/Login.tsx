import { toast } from "sonner";

import { login, ApiError } from "@/api/http";
import { t } from "@/locales/strings";
import { connect } from "@/state/connection";
import { Wordmark } from "@/ui/brand";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";

import { Appearance } from "./Appearance";

export function Login() {
  return (
    <form
      className="login"
      onSubmit={async (e) => {
        e.preventDefault();
        const token = new FormData(e.currentTarget).get("token");
        try {
          await login(String(token));
          connect();
        } catch (error) {
          toast.error(
            t(
              error instanceof ApiError && error.status === 401
                ? "invalidToken"
                : "server",
            ),
          );
        }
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
