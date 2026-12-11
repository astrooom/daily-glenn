import generated from "../generated/config.json";
import type { Lang, Story, TopicKey } from "./types";

export const TOPICS = generated.topics as { key: TopicKey; en: string; sv: string }[];
export const topicName = (key: TopicKey, lang: Lang) => TOPICS.find((t) => t.key === key)?.[lang] ?? key;

/** "CULTURE · LOCAL" category label (SPEC 7.4). */
export function storyLabel(s: Story, lang: Lang, localWord: string) {
  const name = topicName(s.topic, lang).toUpperCase();
  return s.scope === "local" ? `${name} · ${localWord}` : name;
}
