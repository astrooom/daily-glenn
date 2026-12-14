import generated from "../../generated/config.json";
import { RANKING } from "../../lib/ranking.config";
import { topicName } from "../../lib/topics";
import { useApp } from "../../state/AppContext";
import styles from "./ScoreGuide.module.css";

// "How the points work" on How we choose. Every number comes from pipeline/config.yaml (via
// sync-config) or ranking.config.ts, so the explanation can't drift from the real scoring.
const S = generated.scoring;
type Table = Record<string, number>;
const rows = (t: Table) => Object.entries(t).map(([k, v]) => [Number(k), v] as const).sort((a, b) => a[0] - b[0]);
const coverage = (t: Table, outlets: number) => {
  const r = rows(t);
  return r.find(([k]) => k === Math.min(outlets, r[r.length - 1][0]))?.[1] ?? 0;
};
const round1 = (x: number) => Math.round(x * 10) / 10;
const base = (cov: number, impact: number) => round1(S.wCoverage * cov + S.wImpact * impact);

export function ScoreGuide() {
  const { t, lang } = useApp();
  const fmt = new Intl.NumberFormat(lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: 1 });
  const n = (x: number) => fmt.format(x);
  const nat = rows(S.coverageNational), loc = rows(S.coverageLocal);
  const maxOutlets = Math.max(nat[nat.length - 1][0], loc[loc.length - 1][0]);
  const cols = Array.from({ length: maxOutlets }, (_, i) => i + 1);
  const cell = (table: Table, k: number) => n(coverage(table, k));
  const plus = (table: Table, k: number) => (k === rows(table)[rows(table).length - 1][0] ? "+" : "");

  // Worked examples: one story that makes it anyway, one that only makes it with a "More" topic.
  const examples = [
    { outlets: 3, impact: 4, topic: "politics" as const },
    { outlets: 1, impact: 2, topic: "culture" as const },
  ].map((e) => {
    const cov = coverage(S.coverageNational, e.outlets);
    const b = base(cov, e.impact);
    return { ...e, cov, base: b, boosted: round1(b + RANKING.INTEREST_BOOST) };
  });
  const verdict = (score: number) =>
    score > RANKING.NATIONAL_MIN_SCORE
      ? <span className={styles.in}>✓ {t("how.points.in")}</span>
      : <span className={styles.out}>× {t("how.points.out")}</span>;

  return (
    // Collapsed by default so "How we choose" stays short; the summary says what is inside.
    <details className={styles.guide}>
      <summary className={styles.summary}>
        <h2 className={styles.title}>{t("how.points.title")}</h2>
        <p className={styles.intro}>{t("how.points.intro")}</p>
      </summary>

      <h3 className={styles.step}>{t("how.points.coverage")}</h3>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption className={styles.caption}>{t("how.points.tableCaption")}</caption>
          <thead>
            <tr><th scope="col">{t("how.points.outlets")}</th>{cols.map((k) => <th key={k} scope="col">{k}</th>)}</tr>
          </thead>
          <tbody>
            <tr><th scope="row">{t("how.national")}</th>{cols.map((k) => <td key={k}>{k <= nat[nat.length - 1][0] ? cell(S.coverageNational, k) : ""}{k === maxOutlets ? plus(S.coverageNational, k) : ""}</td>)}</tr>
            <tr><th scope="row">{t("how.local")}</th>{cols.map((k) => <td key={k}>{k <= loc[loc.length - 1][0] ? <>{cell(S.coverageLocal, k)}{plus(S.coverageLocal, k)}</> : ""}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className={styles.note}>{t("how.points.coverageNote")}</p>

      <h3 className={styles.step}>{t("how.points.impact")}</h3>
      <ol className={styles.impact} reversed start={5}>
        {[5, 4, 3, 2, 1, 0].map((k) => (
          <li key={k}><span className={styles.pts} aria-hidden="true">{k}</span><span>{t(`how.points.impact${k}`)}</span></li>
        ))}
      </ol>
      <p className={styles.note}>{t("how.points.impactNote")}</p>

      <h3 className={styles.step}>{t("how.points.base")}</h3>
      <p className={styles.formula}>{t("how.points.baseFormula", { wc: n(S.wCoverage), wi: n(S.wImpact) })}</p>

      <h3 className={styles.step}>{t("how.points.yours")}</h3>
      <p className={styles.body}>{t("how.points.yoursBody", { boost: n(RANKING.INTEREST_BOOST) })}</p>

      <h3 className={styles.step}>{t("how.points.edition")}</h3>
      <p className={styles.body}>{t("how.points.editionBody", {
        min: n(RANKING.NATIONAL_MIN_SCORE), max: RANKING.MAX_STORIES,
        share: Math.round(RANKING.LOCAL_SHARE * 100), pos: RANKING.LOCAL_MAX_POSITION,
      })}</p>

      <div className={styles.example}>
        <p className={styles.exTitle}>{t("how.points.example")}</p>
        {examples.map((e) => (
          <div key={e.topic} className={styles.exRow}>
            <p className={styles.exWhat}>{t("how.points.exStory", { outlets: e.outlets, impact: e.impact, topic: topicName(e.topic, lang) })}</p>
            <p className={styles.exCalc}>
              {n(S.wCoverage)} × {n(e.cov)} + {n(S.wImpact)} × {e.impact} = <strong>{n(e.base)}</strong> {verdict(e.base)}
            </p>
            <p className={styles.exCalc}>
              {t("how.points.exMore", { topic: topicName(e.topic, lang) })} {n(e.base)} + {n(RANKING.INTEREST_BOOST)} = <strong>{n(e.boosted)}</strong> {verdict(e.boosted)}
            </p>
          </div>
        ))}
      </div>
    </details>
  );
}
