export type Lang = "sv" | "en";
export type TopicKey = "politics" | "business" | "tech" | "health" | "society" | "culture" | "sports";
/** Topics that only appear in older editions ("world" was dropped on 2026-12-15, DECISIONS D-013). */
export type LegacyTopic = "world";
export type StoryTopic = TopicKey | LegacyTopic;
export type Scope = "local" | "national";

export interface StoryText { headline: string; summary: string; framing?: string }
export interface Source {
  feed_id: string; outlet: string; short: string; badge_color?: "blue" | "red" | "purple" | "gold";
  title: string; url: string; published_at: string;
}
export interface Story {
  id: string; scope: Scope; topic: StoryTopic; base_score: number;
  score_parts: { coverage: number; impact: number };
  source_count: number; single_source: boolean; first_published: string;
  image?: { url: string; credit: string } | null;
  sv: StoryText; en: StoryText; sources: Source[]; fallback: boolean;
}
export interface Edition {
  edition_date: string; published_at: string; generated_at: string;
  window: { from: string; to: string; delay_hours: number };
  pipeline_version: string; llm: { backend: string; model: string; calls?: number };
  stories: Story[]; sample?: boolean;
}
export interface EditionIndexItem { date: string; published_at: string; story_count: number; file?: string }
