import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { EditionComplete } from "../components/EditionComplete/EditionComplete";
import { Icon } from "../components/Icon/Icon";
import { PaperStack } from "../components/PaperStack/PaperStack";
import shuffle from "../components/NewsCardShuffle/NewsCardShuffle.module.css";
import { useIsDesktop, useReducedMotion } from "../hooks/useMediaQuery";
import { useReadState } from "../hooks/useReadState";
import { useSwipe } from "../hooks/useSwipe";
import styles from "./pages.module.css";
import { editionPath, useEditionRoute } from "./useEditionRoute";

// "You're all caught up" as the last card of the stack: same paper, same arrows. ←, the arrow button
// or a swipe to the right goes back to the last story.
export function DonePage() {
  const { t, stories, activeDate, defaultDate } = useEditionRoute();
  const { read } = useReadState(activeDate);
  const navigate = useNavigate();
  const desktop = useIsDesktop();
  const reduced = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const count = stories.filter((s) => read.has(s.id)).length;
  const base = editionPath(activeDate, defaultDate);
  const back = () => navigate(`${base}?card=${Math.max(0, stories.length - 1)}`);
  const { handlers } = useSwipe(cardRef, { onPrev: back, canNext: false, canPrev: stories.length > 0, reducedMotion: reduced, prevDragFactor: 0.4 });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const card = (
    <EditionComplete
      title={t("done.title")}
      next={t("done.next")}
      count={t("done.count", { count })}
      again={t("done.again")}
      onAgain={() => navigate(`${base}?card=0`)}
    />
  );
  const backBtn = (cls: string, size?: number) => (
    <button type="button" className={cls} onClick={back} aria-label={t("done.back")} disabled={!stories.length}>
      <Icon name="prev" size={size} />
    </button>
  );

  if (desktop) {
    return (
      <div className={`${styles.readerDesktop} ${styles.donePage}`}>
        <div className={shuffle.desktop}>
          {backBtn(shuffle.arrow)}
          <PaperStack ref={cardRef} className={shuffle.stack} {...handlers}>{card}</PaperStack>
          <span aria-hidden="true" />
          <p className={shuffle.keys}>{t("done.back")} · ←</p>
        </div>
      </div>
    );
  }
  return (
    <div className={`${styles.page} ${styles.donePage}`}>
      <div className={shuffle.mobile}>
        <div ref={cardRef} className={`${shuffle.top} ${styles.doneCard}`} {...handlers}>{card}</div>
        <div className={shuffle.buttons}>
          {backBtn(shuffle.navBtn, 20)}
          <p className={shuffle.hint}>{t("done.back")}</p>
          <span className={shuffle.navSpacer} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
