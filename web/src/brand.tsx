import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/ui/dialog";
import { t } from "@/locales/strings";

export function QuestMark({ size }: { size: number }) {
  return <img width={size} height={size} src="/questcounter.png" alt="" />;
}

export function Wordmark() {
  return (
    <span className="logo">
      <QuestMark size={44} />
      <span>
        Quest<span className="counter">Counter</span>
      </span>
    </span>
  );
}

// Keep the reference discoverable without changing the everyday task vocabulary.
export function AboutQuestCounter() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          className="about-trigger"
          title={t("about")}
          aria-label={t("about")}
        >
          <Wordmark />
        </button>
      </DialogTrigger>
      <DialogContent className="about-dialog">
        <DialogTitle>
          <Wordmark />
        </DialogTitle>
        <DialogDescription>{t("purpose")}</DialogDescription>
        <section className="origin">
          <h3>{t("counterOrigin")}</h3>
          <p>{t("originStory")}</p>
        </section>
      </DialogContent>
    </Dialog>
  );
}
