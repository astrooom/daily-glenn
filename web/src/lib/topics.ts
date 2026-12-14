import generated from "../generated/config.json";
import type { Lang, LegacyTopic, Story, StoryTopic, TopicKey } from "./types";

export const TOPICS = generated.topics as { key: TopicKey; en: string; sv: string }[];
// Labels for topics that older editions still use; they are not offered as preferences.
const LEGACY: Record<LegacyTopic, { en: string; sv: string }> = { world: { en: "World", sv: "Världen" } };
export const isTopicKey = (key: string): key is TopicKey => TOPICS.some((t) => t.key === key);
export const topicName = (key: StoryTopic, lang: Lang) =>
  TOPICS.find((t) => t.key === key)?.[lang] ?? LEGACY[key as LegacyTopic]?.[lang] ?? key;

/** "CULTURE · LOCAL" category label (SPEC 7.4). */
export function storyLabel(s: Story, lang: Lang, localWord: string) {
  const name = topicName(s.topic, lang).toUpperCase();
  return s.scope === "local" ? `${name} · ${localWord}` : name;
}
