import generated from "../../generated/config.json";
import { RANKING } from "../../lib/ranking.config";
import { isTopicKey, topicName } from "../../lib/topics";
import type { Story } from "../../lib/types";
import { useApp } from "../../state/AppContext";
import styles from "./ScoreDebug.module.css";

const S = generated.scoring;
type Table = Record<string, number>;
const round1 = (x: number) => Math.round(x * 10) / 10;
const scale = (t: Table) => Object.entries(t).map(([k, v]) => [Number(k), v] as const).sort((a, b) => a[0] - b[0]);

/** Debug view (Settings → Advanced): how this story's score and place were worked out, same maths as lib/ranking.ts. */
export function ScoreDebug({ story }: { story: Story }) {
  const { t, lang, prefsApi, settingsApi, stories } = useApp();
  const min = settingsApi.settings.minScore;
  const fmt = new Intl.NumberFormat(lang === "sv" ? "sv-SE" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const n = (x: number) => fmt.format(x);
  const { coverage, impact } = story.score_parts;
  const local = story.scope === "local";
  const topic = topicName(story.topic, lang);
  const pref = isTopicKey(story.topic) ? prefsApi.prefs[story.topic] : undefined;
  const boost = pref === "more" ? RANKING.INTEREST_BOOST : 0;
  const final = round1(story.base_score + boost);
  const passes = final > min;

  // Coverage scale for this scope, with the step this story used.
  const steps = scale(local ? S.coverageLocal : S.coverageNational);
  const top = steps[steps.length - 1][0];
  // Highlight the step that gave this story its points (falls back to the outlet count).
  const used = steps.find(([, v]) => v === coverage)?.[0] ?? Math.min(story.source_count, top);

  // Place in this reader's edition.
  const pos = stories.findIndex((s) => s.id === story.id);
  const ranked = pos >= 0 ? stories[pos] : undefined;
  const sameScope = stories.filter((s) => s.scope === story.scope);
  const localCount = stories.filter((s) => s.scope === "local").length;

  return (
    <details className={styles.box} open onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <summary className={styles.summary}>
        {t("debug.score")}: <strong>{n(final)}</strong>
        <span className={passes ? styles.in : styles.out}>{passes ? "✓" : "✗"} &gt; {n(min)}</span>
      </summary>
      <dl className={styles.list}>
        <dt>{t("debug.coverage")}</dt>
        <dd>
          <strong>{n(coverage)}</strong> <small>{t(story.source_count === 1 ? "debug.coverageWhyOne" : "debug.coverageWhy", { count: story.source_count, scope: t(`how.${story.scope}`).toLowerCase() })}</small>
          <span className={styles.scale} aria-label={t(local ? "debug.scaleLocal" : "debug.scaleNational")}>
            {steps.map(([k, v]) => (
              <span key={k} className={k === used ? styles.step + " " + styles.used : styles.step}>
                {k}{k === top ? "+" : ""} → {n(v)}
              </span>
            ))}
          </span>
          <small>{t(local ? "debug.scaleLocal" : "debug.scaleNational")}</small>
        </dd>
        <dt>{t("debug.impact")}</dt>
        <dd><strong>{n(impact)}</strong> <small>{story.fallback ? t("debug.impactPlain") : t("debug.impactWhy")}</small></dd>
        <dt>{t("debug.base")}</dt>
        <dd>{n(S.wCoverage)} × {n(coverage)} + {n(S.wImpact)} × {n(impact)} = <strong>{n(story.base_score)}</strong></dd>
        <dt>{t("debug.boost")}</dt>
        <dd>
          <strong>+{n(boost)}</strong>{" "}
          <small>{t(pref === "more" ? "debug.prefMore" : pref === "less" ? "debug.prefLess" : "debug.prefNone", { topic, boost: n(RANKING.INTEREST_BOOST) })}</small>
        </dd>
        <dt>{t("debug.final")}</dt>
        <dd>
          {n(story.base_score)} + {n(boost)} = <strong>{n(final)}</strong>{" "}
          <small>{passes ? t("debug.passes", { min: n(min) }) : t("debug.below", { min: n(min) })}</small>
        </dd>
        <dt>{t("debug.place")}</dt>
        <dd>
          {ranked ? (
            <>
              <strong>{t("debug.card", { pos: pos + 1, total: stories.length })}</strong>{" "}
              <small>
                {t(local ? "debug.placeLocal" : "debug.placeNational", {
                  rank: sameScope.findIndex((s) => s.id === story.id) + 1, count: sameScope.length,
                  local: localCount, share: Math.round(RANKING.LOCAL_SHARE * 100), max: RANKING.MAX_STORIES,
                })}
                {ranked.guaranteed && <> {t("debug.guaranteed", { min: n(min) })}</>}
                {ranked.movedUp && <> {t("debug.movedUp", { pos: RANKING.LOCAL_MAX_POSITION })}</>}
              </small>
            </>
          ) : <small>{t("debug.notInEdition")}</small>}
        </dd>
      </dl>
    </details>
  );
}
