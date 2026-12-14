import { flushSync } from "react-dom";

/**
 * Card ⇄ story morph (View Transitions API). The reader's top card and the story page share
 * view-transition-names (sheet, kicker, title), so the card grows into the page and shrinks back.
 * Falls back to a plain navigation without support or with reduced motion.
 */
/** open/back: card ⇄ story. next/prev: from one full story to the neighbouring one (it slides sideways). */
export type MorphKind = "open" | "back" | "next" | "prev";

export const VT = {
  sheet: "dg-sheet", kicker: "dg-kicker", title: "dg-title",
  cardBody: "dg-card-body",    // the rest of the card: fades out in place
  storyBody: "dg-story-body",  // the rest of the story page: rises in after the sheet has grown
} as const;

export function morph(kind: MorphKind, update: () => void): void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || typeof document.startViewTransition !== "function") return update();
  const root = document.documentElement;
  root.dataset.morph = kind;
  const t = document.startViewTransition(() => flushSync(update));
  t.finished.finally(() => { delete root.dataset.morph; });
}
