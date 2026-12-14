import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useReducedMotion } from "../../hooks/useMediaQuery";
import { useReadState } from "../../hooks/useReadState";
import type { RankedStory } from "../../lib/ranking";
import { morph, VT } from "../../lib/viewTransition";
import { useApp } from "../../state/AppContext";
import { EditionComplete } from "../EditionComplete/EditionComplete";
import { Icon } from "../Icon/Icon";
import { Pile, pilePose, pileReserve } from "../PaperStack/Pile";
import { useCardDeck } from "./useCardDeck";
import { PaperStack } from "../PaperStack/PaperStack";
import { Pager, ProgressDots } from "../ProgressDots/ProgressDots";
import { StoryCard } from "../StoryCard/StoryCard";
import styles from "./NewsCardShuffle.module.css";

// Figma: Website / News card shuffle 450:860 (mobile) and the paper-stack reader 538:123 (desktop).
// Change note 473:577: swipe right→left = next, left→right = previous comes back, smooth.
// The motion lives in useCardDeck (shared with onboarding). The pile (Pile.tsx) has one empty sheet per
// card still to come, so it thins out to nothing at the last card.
// "You're all caught up" is the last card of the stack (index === stories.length), so it moves like a story.
export function NewsCardShuffle({ stories, index, setIndex, date, layout, storyHref }: {
  stories: RankedStory[]; index: number; setIndex: (i: number) => void; date: string;
  layout: "desktop" | "mobile"; storyHref: (id: string) => string;
}) {
  const { t } = useApp();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const story = stories[index] as RankedStory | undefined; // undefined on the "all caught up" card
  const last = stories.length; // index of the "all caught up" card
  const { read, markRead } = useReadState(date);
  const open = () => {
    if (!story) return;
    markRead(story.id);
    morph("open", () => navigate(storyHref(story.id)));
  };
  // A story counts as read once you move past it (or open it), not by time on screen (DECISIONS D-010).
  const { cardRef, ghostRef, ghost, peekIndex, hasPeek, handlers, commit, goTo } = useCardDeck({
    index, setIndex, last, layout, reduced, onOpen: open,
    onLeave: (i) => { const s = stories[i]; if (s) markRead(s.id); },
  });

  // Keyboard: ← → move, ↑ / Enter open (SPEC 7.3). Ignore when typing or when a control has focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const tgt = e.target as HTMLElement;
      if (tgt.closest("input, textarea, select, [role=dialog]")) return;
      const onControl = !!tgt.closest("button, a");
      if (e.key === "ArrowRight") { e.preventDefault(); if (index < last) commit("next"); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); if (index > 0) commit("prev"); }
      else if (e.key === "ArrowUp" || (e.key === "Enter" && !onControl)) { e.preventDefault(); open(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!stories.length) return null;
  const ids = stories.map((s) => s.id);
  const readCount = ids.filter((id) => read.has(id)).length;
  const done = (
    <EditionComplete title={t("done.title")} next={t("done.next")} count={t("done.count", { count: readCount })}
      again={t("done.again")} onAgain={() => goTo(0)} />
  );
  /** Card i of the stack: a story, or "all caught up" after the last one. `top` is the live, interactive card. */
  const card = (i: number, top = false) => {
    const s = stories[i];
    if (!s) return layout === "desktop" ? done : <div className={styles.doneFrame}>{done}</div>;
    const dots = <ProgressDots total={stories.length} current={i} readCount={readCount} readIds={read} ids={ids} onSelect={top ? goTo : undefined} />;
    return top
      ? <StoryCard story={s} layout={layout} storyHref={storyHref(s.id)} onOpen={open} morph progress={layout === "desktop" ? dots : undefined} />
      : <StoryCard story={s} layout={layout} storyHref={storyHref(s.id)} progress={layout === "desktop" ? dots : undefined} />;
  };
  const position = t("reader.position", { n: index + 1, total: stories.length });
  const live = <p className="visually-hidden" aria-live="polite" aria-atomic="true">{position}</p>;

  if (layout === "desktop") {
    return (
      <div className={styles.desktop}>
        {live}
        <button type="button" className={styles.arrow} onClick={() => commit("prev")} disabled={index === 0} aria-label={t("reader.prev")}>
          <Icon name="prev" />
        </button>
        <PaperStack ref={cardRef} className={styles.stack} {...handlers} style={{ viewTransitionName: VT.sheet }} pile={{ index, total: last + 1 }}
          ghost={ghost && {
            key: ghost.key, above: ghost.dir === "next" || reduced || ghost.dragged, ref: ghostRef,
            content: card(ghost.index),
          }}
          under={hasPeek ? { transform: pilePose("desktop", 1, index + 1), content: card(peekIndex) } : null}>
          {card(index, true)}
        </PaperStack>
        <button type="button" className={styles.arrow} onClick={() => commit("next")} disabled={index >= last} aria-label={t("reader.next")}>
          <Icon name="next" />
        </button>
        <p className={styles.keys}>{t("reader.keys")}</p>
      </div>
    );
  }

  return (
    <div className={styles.mobile}>
      {live}
      <div className={styles.deck} style={{ marginBottom: pileReserve(last + 1) }}>
        <Pile index={index} total={last + 1} layout="mobile" className={styles.sheet} />
        {hasPeek && (
          <div className={styles.ghost} aria-hidden="true" inert style={{ zIndex: 1, transform: pilePose("mobile", 1, index + 1) }}>
            {card(peekIndex)}
          </div>
        )}
        <div ref={cardRef} className={styles.top} {...handlers} style={{ viewTransitionName: VT.sheet }}>
          {card(index, true)}
        </div>
        {ghost && (
          <div key={ghost.key} ref={ghostRef} className={styles.ghost} aria-hidden="true" inert
            style={{ zIndex: ghost.dir === "next" || reduced || ghost.dragged ? 3 : 1 }}>
            {card(ghost.index)}
          </div>
        )}
      </div>
      <Pager total={stories.length} current={index} onSelect={goTo} />
      <div className={styles.buttons}>
        <button type="button" className={styles.navBtn} onClick={() => commit("prev")} disabled={index === 0} aria-label={t("reader.prev")}>
          <Icon name="prev" size={20} />
        </button>
        <p className={styles.hint}>{t("reader.hint")}</p>
        <button type="button" className={styles.navBtn} onClick={() => commit("next")} disabled={index >= last} aria-label={t("reader.next")}>
          <Icon name="next" size={20} />
        </button>
      </div>
    </div>
  );
}
