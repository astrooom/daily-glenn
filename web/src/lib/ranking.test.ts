import { describe, expect, it } from "vitest";
import { rankStories } from "./ranking";
import { RANKING } from "./ranking.config";
import type { Scope, Story, TopicKey } from "./types";

let n = 0;
function story(base: number, topic: TopicKey = "society", scope: Scope = "national", sources = 1): Story {
  n += 1;
  const t = { headline: `h${n}`, summary: "", framing: "" };
  return {
    id: `s${n}`, scope, topic, base_score: base, score_parts: { coverage: base, impact: base },
    source_count: sources, single_source: sources === 1, first_published: "2026-12-10T08:00:00Z",
    sv: t, en: t, sources: [], fallback: false,
  };
}

describe("rankStories", () => {
  it("boosted 4.0 (→5.1) beats an uninteresting 5.0", () => {
    const a = story(4.0, "culture"); const b = story(5.0, "sports"); const l = story(3, "society", "local");
    const out = rankStories([b, a, l], new Set<TopicKey>(["culture"]));
    expect(out[0].id).toBe(a.id);
    expect(out[0].final).toBe(5.1);
    expect(out[1].id).toBe(b.id);
  });

  it("guarantees one local story even below threshold", () => {
    const stories = [story(4), story(3.5), story(3), story(1.2, "society", "local"), story(0.5, "society", "local")];
    const out = rankStories(stories, new Set());
    const locals = out.filter((s) => s.scope === "local");
    expect(locals).toHaveLength(1);
    expect(locals[0].base_score).toBe(1.2);
  });

  it("places a local story within the first LOCAL_MAX_POSITION cards", () => {
    const stories = [story(5), story(4.9), story(4.8), story(4.7), story(2.5, "society", "local")];
    const out = rankStories(stories, new Set());
    expect(out.findIndex((s) => s.scope === "local")).toBeLessThan(RANKING.LOCAL_MAX_POSITION);
  });

  it("uses the fixed local share and does not pad a short side", () => {
    const nat = Array.from({ length: 20 }, () => story(4));
    const loc = Array.from({ length: 10 }, () => story(3, "society", "local"));
    const out = rankStories([...nat, ...loc], new Set(), { ...RANKING, MAX_STORIES: 50 });
    // eligible 30 → N=30, local slots round(9)=9, national 21 → only 20 exist, not padded
    expect(out.filter((s) => s.scope === "local")).toHaveLength(9);
    expect(out.filter((s) => s.scope === "national")).toHaveLength(20);
    expect(out.every((s) => s.final > 2)).toBe(true);
  });

  it("caps the edition at MAX_STORIES", () => {
    const nat = Array.from({ length: 80 }, () => story(4));
    const loc = Array.from({ length: 40 }, () => story(4, "society", "local"));
    const out = rankStories([...nat, ...loc], new Set());
    expect(out).toHaveLength(RANKING.MAX_STORIES);
    expect(out.filter((s) => s.scope === "local")).toHaveLength(Math.round(RANKING.MAX_STORIES * RANKING.LOCAL_SHARE));
  });

  it("orders ties by source count", () => {
    const a = story(4, "politics", "national", 1); const b = story(4, "politics", "national", 3);
    const out = rankStories([a, b, story(3, "society", "local")], new Set());
    expect(out[0].id).toBe(b.id);
  });

  it("threshold applies to the boosted score", () => {
    const s = story(1.5, "health");
    const out = rankStories([s, story(3, "society", "local")], new Set<TopicKey>(["health"]));
    expect(out.map((x) => x.id)).toContain(s.id); // 1.5 + 1.1 = 2.6 > 2.0
  });
});
