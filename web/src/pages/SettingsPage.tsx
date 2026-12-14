import { useNavigate } from "react-router-dom";
import { ControlButton } from "../components/ControlButton/ControlButton";
import { DebugSettings } from "../components/DebugSettings/DebugSettings";
import { PaperStack } from "../components/PaperStack/PaperStack";
import { ReadingSettings } from "../components/ReadingSettings/ReadingSettings";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { KEYS, writeStored } from "../lib/storage";
import { useApp } from "../state/AppContext";
import type { Settings } from "../state/settings";
import styles from "./pages.module.css";

function LanguageButtons({ value, onChange }: { value: Settings["lang"]; onChange: (l: Settings["lang"]) => void }) {
  const { t } = useApp();
  return (
    <div className={styles.row}>
      {(["sv", "en"] as const).map((l) => (
        <ControlButton key={l} lang={l} state={value === l ? "selected" : "default"} aria-pressed={value === l} onClick={() => onChange(l)}>
          {t(`settings.lang.${l}`)}
        </ControlButton>
      ))}
    </div>
  );
}

/** Advanced settings: score debug view, points threshold, and (for testing) restarting the onboarding. */
function Advanced({ className, summaryClass }: { className?: string; summaryClass: string }) {
  const { t, settingsApi } = useApp();
  const navigate = useNavigate();
  const restart = () => { writeStored(KEYS.onboarded, false); navigate("/onboarding"); };
  return (
    <details className={`${styles.advanced} ${className ?? ""}`}>
      <summary className={summaryClass}>{t("settings.advanced")}</summary>
      <div className={styles.advancedBody}>
        <DebugSettings value={settingsApi.settings} onChange={settingsApi.update} />
        <div className={styles.fs}>
          <ControlButton variant="outline" onClick={restart}>{t("settings.restartOnboarding")}</ControlButton>
          <p className={styles.helpSmall}>{t("settings.restartOnboardingHelp")}</p>
        </div>
      </div>
    </details>
  );
}

// Merges desktop 538:352 / 610:439 and mobile 178:1138 (SPEC 7.6). Every change applies at once.
// Topics are changed under News preferences only; notifications were removed (not built).
export function SettingsPage() {
  const { t, settingsApi } = useApp();
  const { settings, update, reset } = settingsApi;
  const desktop = useIsDesktop();
  const autosave = <p className={styles.saved} role="status">✓ {t("settings.autosave")}</p>;

  if (!desktop) {
    return (
      <div className={styles.page}>
        <h1 className={styles.mTitle}>{t("settings.title")}</h1>
        <p className={styles.mIntro}>{t("settings.intro")}</p>
        <div className={styles.settingsCard}>
          <div className={styles.langRow}>
            <h2 className={styles.legendLike}>{t("settings.language")}</h2>
            <LanguageButtons value={settings.lang} onChange={(lang) => update({ lang })} />
          </div>
          <ReadingSettings value={settings} onChange={update} />
        </div>
        <Advanced className={styles.settingsCard} summaryClass={styles.legendLike} />
        {autosave}
        <ControlButton variant="outline" onClick={reset}>{t("settings.restore")}</ControlButton>
      </div>
    );
  }

  return (
    <PaperStack className={styles.sheetPage}>
      <p className={styles.kicker}>{t("settings.kicker")}</p>
      <h1 className={styles.dTitle}>{t("settings.title")}</h1>
      <hr className={styles.rule} />
      <div className={styles.twoCol}>
        <div className={styles.fs}>
          <h2 className={styles.kicker}>{t("settings.language").toUpperCase()}</h2>
          <p className={styles.help}>{t("settings.languageHelp")}</p>
          <LanguageButtons value={settings.lang} onChange={(lang) => update({ lang })} />
        </div>
        <div className={styles.fs}>
          <h2 className={styles.kicker}>{t("settings.reading")}</h2>
          <ReadingSettings value={settings} onChange={update} />
        </div>
      </div>
      <Advanced summaryClass={styles.kicker} />
      <div className={styles.actions}>
        {autosave}
        <ControlButton onClick={reset}>{t("settings.restore")}</ControlButton>
      </div>
    </PaperStack>
  );
}
