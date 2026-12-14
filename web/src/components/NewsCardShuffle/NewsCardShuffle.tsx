import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useReducedMotion } from "../../hooks/useMediaQuery";
import { useReadState } from "../../hooks/useReadState";
import { useSwipe, type Release } from "../../hooks/useSwipe";
import type { RankedStory } from "../../lib/ranking";
import { morph, VT } from "../../lib/viewTransition";
import { useApp } from "../../state/AppContext";
import { Icon } from "../Icon/Icon";
import { Pile, pilePose, pileReserve } from "../PaperStack/Pile";
import { PaperStack } from "../PaperStack/PaperStack";
import { Pager, ProgressDots } from "../ProgressDots/ProgressDots";
import { StoryCard } from "../StoryCard/StoryCard";
import styles from "./NewsCardShuffle.module.css";

// Figma: Website / News card shuffle 450:860 (mobile) and the paper-stack reader 538:123 (desktop).
// Change note 473:577: swipe right→left = next, left→right = previous comes back, smooth.
//
// Transitions use two layers so old and new card are on screen together, with no gap or flash:
//   next: a copy of the old card is thrown off to the left (at release speed) while the new card
//         rises from where its sheet lay in the pile, and the sheets beneath move up one step;
//   prev: the previous card slides back in from the left on top while the old one sinks onto the pile.
// The pile (Pile.tsx) has one empty sheet per story still to come, so it thins out to nothing at the last card.
// Reduced motion: the two layers cross-fade (SPEC 7.x). A new transition finishes the running one first.

interface Ghost { key: number; story: RankedStory; index: number; dir: "next" | "prev"; from: string; duration: number;
  /** Released from a drag: the story it goes to was already showing underneath, so it is revealed, not flown in. */
  dragged: boolean }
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
  // While dragging: the story underneath (next when dragging left, previous when dragging right).
  const [peek, setPeek] = useState<"next" | "prev" | null>(null);
  const seq = useRef(0);
  const story = stories[index];
  const { read, markRead } = useReadState(date);
  const open = () => {
    if (!story) return;
    markRead(story.id);
    morph("open", () => navigate(storyHref(story.id)));
  };

  const transition = (d: "next" | "prev", release: Release, target?: number) => {
    const el = cardRef.current;
    setPeek(null);
    // Finish whatever is running so rapid presses step cleanly.
    el?.getAnimations().forEach((a) => a.finish());
    ghostRef.current?.getAnimations().forEach((a) => a.finish());
    if (d === "prev" && index === 0) return;
    // A story counts as read once you move past it (or open it), not by time on screen (DECISIONS D-010).
    if (d === "next" && story) markRead(story.id);
    if (d === "next" && index >= stories.length - 1 && target === undefined) {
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
    setGhost({ key: ++seq.current, story, index, dir: d, from: release.from, duration, dragged: release.dx !== 0 });
    setIndex(target ?? (d === "next" ? index + 1 : index - 1));
  };
  /** Jump to a story from the dots / bars, with the same animation as one step. */
  const goTo = (i: number) => {
    if (i === index || i < 0 || i >= stories.length) return;
    transition(i > index ? "next" : "prev", { from: "none", dx: 0, velocity: 0 }, i);
  };

  const { handlers, commit } = useSwipe(cardRef, {
    onOpen: open, onCommit: transition, prevDragFactor: 0.4, openAnimation: false,
    canNext: stories.length > 0, canPrev: index > 0, reducedMotion: reduced,
    onDrag: (dir) => setPeek(dir),
  });
  const peekStory = peek === "next" ? stories[index + 1] : peek === "prev" ? stories[index - 1] : undefined;

  // Runs before paint, so the new card never shows unanimated.
  useLayoutEffect(() => {
    const el = cardRef.current, g = ghostRef.current;
    if (!ghost || !el || !g) return;
    const key = ghost.key;
    const clear = () => setGhost((cur) => (cur?.key === key ? null : cur));
    // Where the card that is moving to or from the top lies as the next sheet of the pile.
    const inStack = pilePose(layout, 1, Math.max(index, ghost.index));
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
      el.animate([{ transform: inStack, opacity: ghost.dragged ? 1 : 0.6 }, { transform: "none", opacity: 1 }],
        { duration: 380, delay: 30, easing: EASE_OUT, fill: "backwards" });
    } else if (ghost.dragged) {
      // Dragged right: the previous story was already lying underneath. The old card slides off to the
      // right and the previous one lifts up into place.
      const w = g.offsetWidth;
      ghostAnim = g.animate([
        { transform: ghost.from, opacity: 1 },
        { transform: `translateX(${w * 1.1}px) translateY(16px) rotate(6deg)`, opacity: 0 },
      ], { duration: 320, easing: EASE_THROW, fill: "forwards" });
      el.animate([{ transform: inStack }, { transform: "none" }], { duration: 320, easing: EASE_OUT, fill: "backwards" });
    } else {
      const w = el.offsetWidth;
      el.animate([{ transform: `translateX(${-w * 1.15}px) rotate(-7deg)` }, { transform: "none" }],
        { duration: 400, easing: "cubic-bezier(.16,1,.3,1)" });
      ghostAnim = g.animate([{ transform: ghost.from, opacity: 1 }, { transform: inStack, opacity: 0 }],
        { duration: 400, easing: EASE_OUT, fill: "forwards" });
      // Its empty sheet settles onto the pile with it (the sheets already there ease down by CSS transition).
      el.parentElement?.querySelector(`[data-pile-sheet="${ghost.index}"]`)
        ?.animate([{ transform: ghost.from, offset: 0 }], { duration: 400, easing: EASE_OUT });
    }
    ghostAnim.finished.then(clear, clear);
  }, [ghost, index, layout, reduced]);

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
        <PaperStack ref={cardRef} className={styles.stack} {...handlers} style={{ viewTransitionName: VT.sheet }} pile={{ index, total: stories.length }}
          ghost={ghost && {
            key: ghost.key, above: ghost.dir === "next" || reduced || ghost.dragged, ref: ghostRef,
            content: <StoryCard story={ghost.story} layout="desktop" storyHref={storyHref(ghost.story.id)}
              progress={<ProgressDots total={stories.length} current={ghost.index} readCount={ids.filter((id) => read.has(id)).length} readIds={read} ids={ids} />} />,
          }}
          under={peekStory && !ghost ? {
            transform: pilePose("desktop", 1, index + 1),
            content: <StoryCard story={peekStory} layout="desktop" storyHref={storyHref(peekStory.id)}
              progress={<ProgressDots total={stories.length} current={index + (peek === "next" ? 1 : -1)} readCount={ids.filter((id) => read.has(id)).length} readIds={read} ids={ids} />} />,
          } : null}>
          <StoryCard
            story={story}
            layout="desktop"
            storyHref={storyHref(story.id)}
            onOpen={open}
            morph
            progress={<ProgressDots total={stories.length} current={index} readCount={ids.filter((id) => read.has(id)).length} readIds={read} ids={ids} onSelect={goTo} />}
          />
        </PaperStack>
        <button type="button" className={styles.arrow} onClick={() => commit("next")} aria-label={t("reader.next")}>
          <Icon name="next" />
        </button>
        <p className={styles.keys}>{t("reader.keys")}</p>
      </div>
    );
  }

  return (
    <div className={styles.mobile}>
      {live}
      <div className={styles.deck} style={{ marginBottom: pileReserve(stories.length) }}>
        <Pile index={index} total={stories.length} layout="mobile" className={styles.sheet} />
        {peekStory && !ghost && (
          <div className={styles.ghost} aria-hidden="true" inert style={{ zIndex: 1, transform: pilePose("mobile", 1, index + 1) }}>
            <StoryCard story={peekStory} layout="mobile" storyHref={storyHref(peekStory.id)} />
          </div>
        )}
        <div ref={cardRef} className={styles.top} {...handlers} style={{ viewTransitionName: VT.sheet }}>
          <StoryCard story={story} layout="mobile" storyHref={storyHref(story.id)} onOpen={open} morph />
        </div>
        {ghost && (
          <div key={ghost.key} ref={ghostRef} className={styles.ghost} aria-hidden="true" inert
            style={{ zIndex: ghost.dir === "next" || reduced || ghost.dragged ? 3 : 1 }}>
            <StoryCard story={ghost.story} layout="mobile" storyHref={storyHref(ghost.story.id)} />
          </div>
        )}
      </div>
      <Pager total={stories.length} current={index} onSelect={goTo} />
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
