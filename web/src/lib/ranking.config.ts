// All personal-ranking numbers in one place (SPEC §6, DECISIONS §11).
export const RANKING = {
  INTEREST_BOOST: 1.1,
  NATIONAL_MIN_SCORE: 2.0,   // eligible if final > this
  LOCAL_MIN_SCORE: 2.0,      // kept separate so it can be lowered if local rarely appears
  LOCAL_SHARE: 0.3,
  MAX_STORIES: 15,           // open decision 5: 15 chosen for a calmer feel (DECISIONS D-008)
  LOCAL_MAX_POSITION: 3,     // a local story appears within the first N cards
} as const;
export type RankingConfig = { [K in keyof typeof RANKING]: number };
