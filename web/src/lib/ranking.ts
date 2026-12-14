import { RANKING, type RankingConfig } from "./ranking.config";
import type { Story, TopicKey } from "./types";

export interface RankedStory extends Story {
  final: number;
  /** Shown only because one local story is always included (it did not clear the threshold). */
  guaranteed?: boolean;
  /** Moved up so a local story is within the first LOCAL_MAX_POSITION cards. */
  movedUp?: boolean;
}

const byFinal = (a: RankedStory, b: RankedStory) => b.final - a.final || b.source_count - a.source_count;

/** Deterministic client-side ranking (SPEC §6). Pure: same input, same output. */
export function rankStories(stories: Story[], interested: ReadonlySet<TopicKey>, cfg: RankingConfig = RANKING): RankedStory[] {
  const scored: RankedStory[] = stories.map((s) => ({
    ...s,
    final: Math.round((s.base_score + (interested.has(s.topic as TopicKey) ? cfg.INTEREST_BOOST : 0)) * 10) / 10,
  }));
  const local = scored.filter((s) => s.scope === "local").sort(byFinal);
  const national = scored.filter((s) => s.scope === "national").sort(byFinal);
  const eligLocal = local.filter((s) => s.final > cfg.LOCAL_MIN_SCORE);
  const eligNational = national.filter((s) => s.final > cfg.NATIONAL_MIN_SCORE);

  const n = Math.min(cfg.MAX_STORIES, eligLocal.length + eligNational.length);
  const localSlots = Math.max(1, Math.round(n * cfg.LOCAL_SHARE));
  // Fixed distribution; a short side is not padded with sub-threshold stories.
  let chosenLocal = eligLocal.slice(0, localSlots);
  const chosenNational = eligNational.slice(0, Math.max(0, n - localSlots));
  // Local guarantee: the top local story even if nothing local is eligible.
  if (chosenLocal.length === 0 && local.length > 0) chosenLocal = [{ ...local[0], guaranteed: true }];

  const out = [...chosenNational, ...chosenLocal].sort(byFinal);
  // Make sure a local story is within the first LOCAL_MAX_POSITION cards.
  const firstLocal = out.findIndex((s) => s.scope === "local");
  const maxIdx = cfg.LOCAL_MAX_POSITION - 1;
  if (firstLocal > maxIdx) {
    const [loc] = out.splice(firstLocal, 1);
    out.splice(maxIdx, 0, { ...loc, movedUp: true });
  }
  return out;
}
