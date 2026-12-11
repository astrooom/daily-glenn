// The pile of stories still to come, drawn as empty sheets under the top card. One sheet per
// remaining story, so the pile gets thinner with every card and is gone at the last one.
// Each sheet belongs to a story (stable key and tilt) and only its depth changes as the reader moves.

const STEP = 4;        // px of edge showing per sheet near the top…
const DEEP_STEP = 2;   // …and per sheet further down, so a 15-story pile stays modest
const FULL_STEPS = 6;

/** How far below the top card a sheet at this depth sits (depth 1 = next story). */
export const pileDrop = (depth: number) =>
  depth <= FULL_STEPS ? Math.max(0, depth) * STEP : FULL_STEPS * STEP + (depth - FULL_STEPS) * DEEP_STEP;

// Hand-stacked, not random: a fixed tilt and sideways nudge per story (MAX_STORIES = 15).
const TILT = [-1.1, 0.5, -0.7, 0.9, -1.4, 0.3, -0.5, 1.1, -0.9, 0.6, -1.2, 0.4, -0.3, 0.8, -1.0];
const NUDGE = [-2, 3, 1, -3, 2, -1, 4, -2, 0, 3, -4, 1, -1, 2, -3];

export type PileLayout = "desktop" | "mobile";

/** Transform of the sheet for story `storyIndex` when it lies `depth` places under the top card. */
export function pilePose(layout: PileLayout, depth: number, storyIndex: number): string {
  if (depth <= 0) return "none";
  const k = storyIndex % TILT.length;
  if (layout === "mobile") return `translate(${NUDGE[k] / 2}px, ${pileDrop(depth)}px)`;
  return `translate(${NUDGE[k]}px, ${pileDrop(depth)}px) rotate(${TILT[k]}deg)`;
}

/** Space to keep free under the top card for a whole edition, so the page never moves as the pile thins. */
export const pileReserve = (total: number) => pileDrop(total - 1);

export function Pile({ index, total, layout, className }: { index: number; total: number; layout: PileLayout; className: string }) {
  const sheets = [];
  for (let i = total - 1; i > index; i--) {   // deepest first, so nearer sheets paint on top
    sheets.push(<div key={i} className={className} data-pile-sheet={i} aria-hidden="true" style={{ transform: pilePose(layout, i - index, i) }} />);
  }
  return <>{sheets}</>;
}
