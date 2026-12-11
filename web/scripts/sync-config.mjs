// Generates src/generated/config.json from pipeline/config.yaml so topics and the source list
// have one source of truth (SPEC §5.3, §7.7). Runs before dev, build and test.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const here = dirname(fileURLToPath(import.meta.url));
const cfg = YAML.parse(readFileSync(resolve(here, "../../pipeline/config.yaml"), "utf8"));
const out = {
  topics: cfg.topics.map(({ key, en, sv }) => ({ key, en, sv })),
  feeds: cfg.feeds
    .filter((f) => f.enabled)
    .map(({ id, name, short, badge_color, scope }) => ({ id, name, short, badge_color, scope })),
  edition: { time: cfg.schedule.edition_time, delayHours: cfg.edition.delay_hours, timezone: cfg.timezone },
  // Shown on "How we choose" so the explanation always matches the real scoring.
  scoring: {
    wCoverage: cfg.scoring.w_coverage,
    wImpact: cfg.scoring.w_impact,
    coverageNational: cfg.scoring.coverage_national,
    coverageLocal: cfg.scoring.coverage_local,
  },
};
mkdirSync(resolve(here, "../src/generated"), { recursive: true });
writeFileSync(resolve(here, "../src/generated/config.json"), JSON.stringify(out, null, 2) + "\n");
console.log(`sync-config: ${out.topics.length} topics, ${out.feeds.length} feeds`);
