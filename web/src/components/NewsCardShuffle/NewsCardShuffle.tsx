import { useEffect, useLayoutEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useReducedMotion } from "../../hooks/useMediaQuery";
import { useMarkReadAfter, useReadState } from "../../hooks/useReadState";
import { useSwipe } from "../../hooks/useSwipe";
import type { RankedStory } from "../../lib/ranking";
import { useApp } from "../../state/AppContext";
import { Icon } from "../Icon/Icon";
import { PaperStack } from "../PaperStack/PaperStack";
import { Pager, ProgressDots } from "../ProgressDots/ProgressDots";
import { StoryCard } from "../StoryCard/StoryCard";
import styles from "./NewsCardShuffle.module.css";

// Figma: Website / News card shuffle 450:860 (mobile) and the paper-stack reader 538:123 (desktop).
// Change note 473:577: swipe right→left = next, left→right = previous comes back, smooth.
export function NewsCardShuffle({ stories, index, setIndex, date, layout, storyHref, doneHref }: {
  stories: RankedStory[]; index: number; setIndex: (i: number) => void; date: string;
  layout: "desktop" | "mobile"; storyHref: (id: string) => string; doneHref: string;
}) {
  const { t } = useApp();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const dir = useRef<"next" | "prev" | null>(null);
  const story = stories[index];
  const { read, markRead } = useReadState(date);
  useMarkReadAfter(story?.id, markRead);

  const goNext = () => {
    dir.current = "next";
    if (index >= stories.length - 1) navigate(doneHref);
    else setIndex(index + 1);
  };
  const goPrev = () => { if (index > 0) { dir.current = "prev"; setIndex(index - 1); } };
  const open = () => { if (story) { markRead(story.id); navigate(storyHref(story.id)); } };

  const { handlers, commit } = useSwipe(cardRef, {
    onNext: goNext, onPrev: goPrev, onOpen: open,
    canNext: stories.length > 0, canPrev: index > 0, reducedMotion: reduced,
  });

  // Entry animation for the new top card: revealed from the stack (next) or back from the left (prev).
  useLayoutEffect(() => {
    const el = cardRef.current;
    const d = dir.current;
    dir.current = null;
    if (!el || !d) return;
    const frames: Keyframe[] = reduced
      ? [{ opacity: 0 }, { opacity: 1 }]
      : d === "prev"
        ? [{ transform: `translateX(${-el.offsetWidth * 1.1}px) rotate(-4deg)` }, { transform: "none" }]
        : [{ transform: "translateY(12px) scale(0.97)", opacity: 0.6 }, { transform: "none", opacity: 1 }];
    el.animate(frames, { duration: reduced ? 160 : 260, easing: "cubic-bezier(.2,.8,.2,1)" });
  }, [index, reduced]);

  // Keyboard: ← → move, ↑ / Enter open (SPEC 7.3). Ignore when typing or when a control has focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const tgt = e.target as HTMLElement;
      if (tgt.closest("input, textarea, select, [role=dialog]")) return;
      const onControl = !!tgt.closest("button, a");
      if (e.key === "ArrowRight") { e.preventDefault(); commit("next"); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); if (index > 0) commit("prev"); }
      else if (e.key === "ArrowUp" || (e.key === "Enter" && !onControl)) { e.preventDefault(); open(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!story) return null;
  const ids = stories.map((s) => s.id);
  const position = t("reader.position", { n: index + 1, total: stories.length });
  const live = <p className="visually-hidden" aria-live="polite" aria-atomic="true">{position}</p>;

  if (layout === "desktop") {
    return (
      <div className={styles.desktop}>
        {live}
        <button type="button" className={styles.arrow} onClick={() => commit("prev")} disabled={index === 0} aria-label={t("reader.prev")}>
          <Icon name="prev" />
        </button>
        <PaperStack ref={cardRef} className={styles.stack} {...handlers}>
          <StoryCard
            story={story}
            layout="desktop"
            storyHref={storyHref(story.id)}
            progress={<ProgressDots total={stories.length} current={index} readCount={ids.filter((id) => read.has(id)).length} readIds={read} ids={ids} />}
          />
        </PaperStack>
        <button type="button" className={styles.arrow} onClick={() => commit("next")} aria-label={t("reader.next")}>
          <Icon name="next" />
        </button>
        <p className={styles.keys}>{t("reader.keys")}</p>
      </div>
    );
  }

  const behind = Math.min(2, stories.length - 1 - index);
  return (
    <div className={styles.mobile}>
      {live}
      <div className={styles.deck} style={{ paddingBottom: behind * 10 }}>
        {behind >= 2 && <div className={`${styles.sheet} ${styles.sheet2}`} aria-hidden="true" />}
        {behind >= 1 && <div className={`${styles.sheet} ${styles.sheet1}`} aria-hidden="true" />}
        <div ref={cardRef} className={styles.top} {...handlers}>
          <StoryCard story={story} layout="mobile" storyHref={storyHref(story.id)} />
        </div>
      </div>
      <Pager total={stories.length} current={index} />
      <div className={styles.buttons}>
        <button type="button" className={styles.navBtn} onClick={() => commit("prev")} disabled={index === 0} aria-label={t("reader.prev")}>
          <Icon name="prev" size={20} />
        </button>
        <p className={styles.hint}>{t("reader.hint")}</p>
        <button type="button" className={styles.navBtn} onClick={() => commit("next")} aria-label={t("reader.next")}>
          <Icon name="next" size={20} />
        </button>
      </div>
    </div>
  );
}
