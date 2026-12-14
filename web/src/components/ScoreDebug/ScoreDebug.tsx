import generated from "../../generated/config.json";
import { RANKING } from "../../lib/ranking.config";
import { topicName } from "../../lib/topics";
import type { Story } from "../../lib/types";
import { useApp } from "../../state/AppContext";
import styles from "./ScoreDebug.module.css";

const S = generated.scoring;
const round1 = (x: number) => Math.round(x * 10) / 10;

/** Debug view (Settings → debug): how this story's score was worked out, same maths as lib/ranking.ts. */
export function ScoreDebug({ story }: { story: Story }) {
  const { t, lang, prefsApi, settingsApi } = useApp();
  const min = settingsApi.settings.minScore;
  const fmt = new Intl.NumberFormat(lang === "sv" ? "sv-SE" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const n = (x: number) => fmt.format(x);
  const { coverage, impact } = story.score_parts;
  const boosted = prefsApi.interested.has(story.topic);
  const boost = boosted ? RANKING.INTEREST_BOOST : 0;
  const final = round1(story.base_score + boost);
  const passes = final > min;

  return (
    <details className={styles.box} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <summary className={styles.summary}>
        {t("debug.score")}: <strong>{n(final)}</strong>
        <span className={passes ? styles.in : styles.out}>{passes ? "✓" : "✗"} &gt; {n(min)}</span>
      </summary>
      <dl className={styles.list}>
        <dt>{t("debug.coverage")}</dt>
        <dd>{n(coverage)} <small>{t("debug.coverageWhy", { count: story.source_count, scope: t(`how.${story.scope}`).toLowerCase() })}</small></dd>
        <dt>{t("debug.impact")}</dt>
        <dd>{n(impact)} <small>{story.fallback ? t("debug.impactPlain") : t("debug.impactWhy")}</small></dd>
        <dt>{t("debug.base")}</dt>
        <dd>{n(S.wCoverage)} × {n(coverage)} + {n(S.wImpact)} × {n(impact)} = <strong>{n(story.base_score)}</strong></dd>
        <dt>{t("debug.boost")}</dt>
        <dd>{boosted ? `+${n(boost)}` : "+0"} <small>{t(boosted ? "debug.boostYes" : "debug.boostNo", { topic: topicName(story.topic, lang) })}</small></dd>
        <dt>{t("debug.final")}</dt>
        <dd>
          <strong>{n(final)}</strong>{" "}
          <small>{passes ? t("debug.passes", { min: n(min) }) : t(story.scope === "local" ? "debug.localGuarantee" : "debug.below", { min: n(min) })}</small>
        </dd>
      </dl>
    </details>
  );
}
