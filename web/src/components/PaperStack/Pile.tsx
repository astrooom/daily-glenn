// The pile of stories still to come, drawn as empty sheets under the top card. One sheet per
// remaining story, so the pile gets thinner with every card and is gone at the last one.
// Each sheet belongs to a story (stable key and tilt) and only its depth changes as the reader moves.

const STEP = 4;        // px of edge showing per sheet near the top…
const DEEP_STEP = 2;   // …and per sheet further down, so a 15-story pile stays modest
const FULL_STEPS = 5;

/** How far below the top card a sheet at this depth sits (depth 1 = next story). */
export const pileDrop = (depth: number) =>
  depth <= FULL_STEPS ? Math.max(0, depth) * STEP : FULL_STEPS * STEP + (depth - FULL_STEPS) * DEEP_STEP;

export type PileLayout = "desktop" | "mobile";

/** Transform of a sheet lying `depth` places under the top card: squared up, like the edge of a ream. */
export function pilePose(_layout: PileLayout, depth: number, _storyIndex: number): string {
  return depth <= 0 ? "none" : `translateY(${pileDrop(depth)}px)`;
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
