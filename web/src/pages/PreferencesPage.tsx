import { PaperStack } from "../components/PaperStack/PaperStack";
import { TopicPreferenceRow } from "../components/TopicPreferenceRow/TopicPreferenceRow";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { TOPICS } from "../lib/topics";
import { useApp } from "../state/AppContext";
import styles from "./pages.module.css";

// Desktop grid 538:289 / 610:314, mobile list 178:1309. One MORE switch per topic (D-017); saved automatically.
// No "Local" toggle: local share is fixed by LOCAL_SHARE (DECISIONS §11.1).
export function PreferencesPage() {
  const { t, lang, prefsApi } = useApp();
  const desktop = useIsDesktop();
  const rows = TOPICS.map((tp) => (
    <TopicPreferenceRow
      key={tp.key}
      topic={tp.key}
      name={tp[lang]}
      more={prefsApi.prefs[tp.key] === "more"}
      onChange={(on) => prefsApi.setMore(tp.key, on)}
      layout={desktop ? "grid" : "list"}
    />
  ));
  const saved = <p className={styles.saved} role="status">✓ {t("prefs.saved")}</p>;
  if (desktop) {
    return (
      <PaperStack className={styles.sheetPage}>
        <h1 className={styles.dTitle}>{t("prefs.title")}</h1>
        <p className={styles.dIntro}>{t("prefs.intro")}</p>
        <div className={styles.prefGrid}>{rows}</div>
        {saved}
      </PaperStack>
    );
  }
  return (
    <div className={styles.page}>
      <h1 className={styles.mTitle}>{t("prefs.mobileTitle")}</h1>
      <p className={styles.mIntro}>{t("prefs.mobileIntro")}</p>
      <div className={styles.prefList}>{rows}</div>
      {saved}
    </div>
  );
}
