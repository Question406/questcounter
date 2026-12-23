import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { t } from "./strings";

export function Wordmark() {
  return (
    <span className="logo">
      <img width="32" height="32" src="/questcounter.svg" alt="" />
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

// The empty workspace shows a small stack of assignment slips.
export function QuestSlips() {
  return (
    <svg
      className="quest-slips"
      aria-hidden="true"
      viewBox="0 0 208 134"
      fill="none"
    >
      <g strokeWidth="1.5">
        <rect
          x="49"
          y="32"
          width="122"
          height="77"
          rx="8"
          transform="rotate(12 110 70)"
          fill="var(--tint)"
          stroke="var(--slip-edge)"
        />
        <g transform="rotate(-7 101 67)">
          <rect
            x="34"
            y="24"
            width="126"
            height="82"
            rx="8"
            fill="var(--bg)"
            stroke="var(--slip-edge)"
          />
          <path
            d="M129 26V104"
            stroke="var(--slip-edge)"
            strokeDasharray="4 4"
          />
          <rect
            x="47"
            y="39"
            width="20"
            height="20"
            rx="6"
            fill="var(--accent)"
          />
          <path
            d="m52 49 3.5 3.5 7-7"
            stroke="var(--bg)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M78 45h34M78 54h22"
            stroke="var(--accent)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M49 74h65M49 84h47"
            stroke="var(--slip-edge)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M140 41h9M140 47h9M140 53h9M140 57h9M140 68h9M140 76h9M140 83h9M140 87h9"
            stroke="var(--slip-edge)"
            strokeWidth="2.5"
          />
        </g>
      </g>
      <path
        d="m170 8 3.5 9.5L183 21l-9.5 3.5L170 34l-3.5-9.5L157 21l9.5-3.5Z"
        fill="var(--gold)"
      />
      <path
        d="m26 77 2.2 6L34 85l-5.8 2L26 93l-2.2-6L18 85l5.8-2Z"
        fill="var(--accent)"
      />
    </svg>
  );
}
