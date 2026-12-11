import generated from "../generated/config.json";
import { PaperStack } from "../components/PaperStack/PaperStack";
import { ScoreGuide } from "../components/ScoreGuide/ScoreGuide";
import { SourceBadge } from "../components/SourceBadge/SourceBadge";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { EDITION_TIME } from "../lib/dates";
import { useApp } from "../state/AppContext";
import styles from "./pages.module.css";

const FEEDS = generated.feeds;

// Desktop 538:427 / 610:581 (editorial + "Our sources" rail), mobile 178:1045. Copy lives in i18n.
export function HowWeChoosePage() {
  const { t } = useApp();
  const desktop = useIsDesktop();
  const sections = [1, 2, 3, 4].map((n) => (
    <section key={n} className={styles.howSection}>
      <h2 className={styles.h2}>{t(`how.s${n}.title`)}</h2>
      <p className={styles.para}>{t(`how.s${n}.body`)}</p>
    </section>
  ));
  const sourceGroup = (scope: "local" | "national") => (
    <div className={styles.sourceGroup}>
      <h3 className={styles.groupTitle}>{t(`how.${scope}`)}</h3>
      <ul className={styles.sourceUl}>
        {FEEDS.filter((f) => f.scope === scope).map((f) => (
          <li key={f.id}><SourceBadge short={f.short} color={f.badge_color} /> {f.name}</li>
        ))}
      </ul>
    </div>
  );
  const transparency = (
    <aside className={styles.transparency} aria-labelledby="tr-h">
      <h3 id="tr-h">{t("how.transparency")}</h3>
      <p>{t("how.transparencyBody")}</p>
    </aside>
  );
  const sources = (
    <section aria-labelledby="src-h" className={styles.sourcesRail}>
      <h2 id="src-h" className={styles.kicker}>{t("how.sources")}</h2>
      {sourceGroup("local")}
      {sourceGroup("national")}
      {transparency}
    </section>
  );

  if (desktop) {
    return (
      <PaperStack className={styles.sheetPage}>
        <div className={styles.howGrid}>
          <div>
            <p className={styles.kicker}>{t("how.kicker")}</p>
            <h1 className={styles.dTitle}>{t("how.title")}</h1>
            <p className={styles.dIntro}>{t("how.intro")}</p>
            {sections}
            <ScoreGuide />
          </div>
          {sources}
        </div>
      </PaperStack>
    );
  }
  return (
    <div className={styles.page}>
      <p className={styles.kicker}>{t("how.mobileKicker")}</p>
      <h1 className={styles.mTitle}>{t("how.mobileTitle")}</h1>
      <hr className={styles.rule} />
      {sections}
      <ScoreGuide />
      <div className={styles.infoBox}>
        <p className={styles.boxTitle}>{t("how.boxTitle", { time: EDITION_TIME })}</p>
        <p className={styles.boxMeta}>{t("how.boxBody")}</p>
      </div>
      {sources}
    </div>
  );
}
