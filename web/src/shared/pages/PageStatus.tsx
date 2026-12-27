import { t } from "@/locales/strings";

export function PageStatus({
  loading,
  failed,
  retry,
}: {
  loading: boolean;
  failed?: boolean;
  retry: () => void;
}) {
  return failed ? (
    <p className="labBlank" role="alert">
      {t("server")}{" "}
      <button className="link" onClick={retry}>
        {t("retryNow")}
      </button>
    </p>
  ) : loading ? (
    <div className="labBlank" role="status">
      …
    </div>
  ) : null;
}
