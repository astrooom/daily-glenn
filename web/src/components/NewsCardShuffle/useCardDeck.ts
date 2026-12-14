import { useLayoutEffect, useRef, useState } from "react";
import { useSwipe, type Release } from "../../hooks/useSwipe";
import { pilePose, type PileLayout } from "../PaperStack/Pile";

// The card-stack motion shared by the reader (NewsCardShuffle) and onboarding, so both move the same way.
// Transitions use two layers so old and new card are on screen together, with no gap or flash:
//   next: a copy of the old card is thrown off to the left (at release speed) while the new card
//         rises from where its sheet lay in the pile, and the sheets beneath move up one step;
//   prev: the previous card slides back in from the left on top while the old one sinks onto the pile.
// While dragging, the card the drag heads to lies underneath (peek), so it is never a blank sheet.
// Reduced motion: the two layers cross-fade (SPEC 7.x). A new transition finishes the running one first.

export interface Ghost { key: number; index: number; dir: "next" | "prev"; from: string; duration: number;
  /** Released from a drag: the card it goes to was already showing underneath, so it is revealed, not flown in. */
  dragged: boolean }
const EASE_OUT = "cubic-bezier(.2,.8,.2,1)";
const EASE_THROW = "cubic-bezier(.25,.6,.35,1)";

export function useCardDeck({ index, setIndex, last, layout, reduced, onLeave, onOpen }: {
  index: number; setIndex: (i: number) => void;
  /** Highest index (the stack's last card). */
  last: number; layout: PileLayout; reduced: boolean;
  /** Called when moving on past card `index` (not when going back). */
  onLeave?: (index: number) => void;
  /** Swipe up / open the top card. */
  onOpen?: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  // While dragging: the card underneath (next when dragging left, previous when dragging right).
  const [peek, setPeek] = useState<"next" | "prev" | null>(null);
  const seq = useRef(0);

  const transition = (d: "next" | "prev", release: Release, target?: number) => {
    const el = cardRef.current;
    setPeek(null);
    // Finish whatever is running so rapid presses step cleanly.
    el?.getAnimations().forEach((a) => a.finish());
    ghostRef.current?.getAnimations().forEach((a) => a.finish());
    if (d === "prev" && index === 0) return;
    if (d === "next") onLeave?.(index);
    if (d === "next" && index >= last && target === undefined) return;
    let duration = 360;
    if (d === "next" && release.velocity < 0 && el) {
      // Keep the speed of a flick: time = remaining distance / release velocity.
      const remaining = el.offsetWidth * 1.2 + release.dx;
      duration = Math.min(360, Math.max(180, remaining / -release.velocity));
    }
    if (el) el.style.transform = "";
    setGhost({ key: ++seq.current, index, dir: d, from: release.from, duration, dragged: release.dx !== 0 });
    setIndex(target ?? (d === "next" ? index + 1 : index - 1));
  };
  /** Jump to a card from the dots / bars, with the same animation as one step. */
  const goTo = (i: number) => {
    if (i === index || i < 0 || i > last) return;
    transition(i > index ? "next" : "prev", { from: "none", dx: 0, velocity: 0 }, i);
  };

  const { handlers, commit } = useSwipe(cardRef, {
    onOpen, onCommit: transition, prevDragFactor: 0.4, openAnimation: false,
    canNext: index < last, canPrev: index > 0, reducedMotion: reduced,
    onDrag: (dir) => setPeek(dir),
  });
  const peekIndex = peek === "next" ? index + 1 : peek === "prev" ? index - 1 : -1;
  const hasPeek = !ghost && peekIndex >= 0 && peekIndex <= last;

  // Runs before paint, so the new card never shows unanimated.
  useLayoutEffect(() => {
    const el = cardRef.current, g = ghostRef.current;
    if (!ghost) return;
    // The stack was replaced (e.g. onboarding's summary page): nothing to animate, drop the copy.
    if (!el || !g) { setGhost(null); return; }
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
      // Dragged right: the previous card was already lying underneath. The old card slides off to the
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

  return { cardRef, ghostRef, ghost, peekIndex, hasPeek, handlers, commit, goTo };
}
