import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useReducedMotion } from "../../hooks/useMediaQuery";
import { useMarkReadAfter, useReadState } from "../../hooks/useReadState";
import { useSwipe, type Release } from "../../hooks/useSwipe";
import type { RankedStory } from "../../lib/ranking";
import { useApp } from "../../state/AppContext";
import { Icon } from "../Icon/Icon";
import { PaperStack } from "../PaperStack/PaperStack";
import { Pager, ProgressDots } from "../ProgressDots/ProgressDots";
import { StoryCard } from "../StoryCard/StoryCard";
import styles from "./NewsCardShuffle.module.css";

// Figma: Website / News card shuffle 450:860 (mobile) and the paper-stack reader 538:123 (desktop).
// Change note 473:577: swipe right→left = next, left→right = previous comes back, smooth.
//
// Transitions use two layers so old and new card are on screen together, with no gap or flash:
//   next: a copy of the old card is thrown off to the left (at release speed) while the new card
//         rises out of the stack underneath;
//   prev: the previous card slides back in from the left on top while the old one sinks into the stack.
// Reduced motion: the two layers cross-fade (SPEC 7.x). A new transition finishes the running one first.

interface Ghost { key: number; story: RankedStory; index: number; dir: "next" | "prev"; from: string; duration: number }
const EASE_OUT = "cubic-bezier(.2,.8,.2,1)";
const EASE_THROW = "cubic-bezier(.25,.6,.35,1)";
export function NewsCardShuffle({ stories, index, setIndex, date, layout, storyHref, doneHref }: {
  stories: RankedStory[]; index: number; setIndex: (i: number) => void; date: string;
  layout: "desktop" | "mobile"; storyHref: (id: string) => string; doneHref: string;
}) {
  const { t } = useApp();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const seq = useRef(0);
  const story = stories[index];
  const { read, markRead } = useReadState(date);
  useMarkReadAfter(story?.id, markRead);
  const open = () => { if (story) { markRead(story.id); navigate(storyHref(story.id)); } };

  const transition = (d: "next" | "prev", release: Release) => {
    const el = cardRef.current;
    // Finish whatever is running so rapid presses step cleanly.
    el?.getAnimations().forEach((a) => a.finish());
    ghostRef.current?.getAnimations().forEach((a) => a.finish());
    if (d === "prev" && index === 0) return;
    if (d === "next" && index >= stories.length - 1) {
      // Last card: throw it off, then show the "edition complete" page.
      if (!el || reduced) return navigate(doneHref);
      const w = el.offsetWidth;
      el.animate([{ transform: release.from }, { transform: `translateX(${-w * 1.2}px) rotate(-8deg)`, opacity: 0 }],
        { duration: 280, easing: EASE_THROW, fill: "forwards" }).finished.then(() => navigate(doneHref), () => {});
      return;
    }
    let duration = 360;
    if (d === "next" && release.velocity < 0 && el) {
      // Keep the speed of a flick: time = remaining distance / release velocity.
      const remaining = el.offsetWidth * 1.2 + release.dx;
      duration = Math.min(360, Math.max(180, remaining / -release.velocity));
    }
    if (el) el.style.transform = "";
    setGhost({ key: ++seq.current, story, index, dir: d, from: release.from, duration });
    setIndex(d === "next" ? index + 1 : index - 1);
  };

  const { handlers, commit } = useSwipe(cardRef, {
    onOpen: open, onCommit: transition, prevDragFactor: 0.4,
    canNext: stories.length > 0, canPrev: index > 0, reducedMotion: reduced,
  });

  // Runs before paint, so the new card never shows unanimated.
  useLayoutEffect(() => {
    const el = cardRef.current, g = ghostRef.current;
    if (!ghost || !el || !g) return;
    const key = ghost.key;
    const clear = () => setGhost((cur) => (cur?.key === key ? null : cur));
    const desktop = layout === "desktop";
    // Where a card sits when it is the next sheet in the stack.
    const inStack = desktop ? "translate(4px, -14px) rotate(-2.1deg)" : "translateY(10px) scale(0.98)";
    let ghostAnim: Animation;
    if (reduced) {
      ghostAnim = g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: "ease", fill: "forwards" });
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease" });
    } else if (ghost.dir === "next") {
      const w = g.offsetWidth;
      ghostAnim = g.animate([
        { transform: ghost.from, opacity: 1 },
        { opacity: 1, offset: 0.75 },
        { transform: `translateX(${-w * 1.2}px) translateY(24px) rotate(-9deg)`, opacity: 0 },
      ], { duration: ghost.duration, easing: EASE_THROW, fill: "forwards" });
      el.animate([{ transform: inStack, opacity: 0.6 }, { transform: "none", opacity: 1 }],
        { duration: 380, delay: 30, easing: EASE_OUT, fill: "backwards" });
    } else {
      const w = el.offsetWidth;
      el.animate([{ transform: `translateX(${-w * 1.15}px) rotate(-7deg)` }, { transform: "none" }],
        { duration: 400, easing: "cubic-bezier(.16,1,.3,1)" });
      ghostAnim = g.animate([{ transform: ghost.from, opacity: 1 }, { transform: inStack, opacity: 0 }],
        { duration: 400, easing: EASE_OUT, fill: "forwards" });
    }
    ghostAnim.finished.then(clear, clear);
  }, [ghost, layout, reduced]);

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
        <PaperStack ref={cardRef} className={styles.stack} {...handlers}
          ghost={ghost && {
            key: ghost.key, above: ghost.dir === "next" || reduced, ref: ghostRef,
            content: <StoryCard story={ghost.story} layout="desktop" storyHref={storyHref(ghost.story.id)}
              progress={<ProgressDots total={stories.length} current={ghost.index} readCount={ids.filter((id) => read.has(id)).length} readIds={read} ids={ids} />} />,
          }}>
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
        {ghost && (
          <div key={ghost.key} ref={ghostRef} className={styles.ghost} aria-hidden="true" inert
            style={{ zIndex: ghost.dir === "next" || reduced ? 3 : 1 }}>
            <StoryCard story={ghost.story} layout="mobile" storyHref={storyHref(ghost.story.id)} />
          </div>
        )}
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
