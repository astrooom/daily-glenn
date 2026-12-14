import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ControlButton } from "../components/ControlButton/ControlButton";
import { DebugSettings } from "../components/DebugSettings/DebugSettings";
import { PaperStack } from "../components/PaperStack/PaperStack";
import { ReadingSettings } from "../components/ReadingSettings/ReadingSettings";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { useApp } from "../state/AppContext";
import { defaultSettings, type Settings } from "../state/settings";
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

/** Desktop-only design items (538:352): persisted locally, nothing is sent (SPEC 7.6). */
function ComingSoon({ value, onChange }: { value: Settings; onChange: (p: Partial<Settings>) => void }) {
  const { t } = useApp();
  return (
    <div className={styles.twoCol}>
      <fieldset className={styles.fs}>
        <legend className={styles.kicker}>{t("settings.summary")}</legend>
        <p className={styles.help}>{t("settings.summaryHelp")}</p>
        {(["daily", "weekly"] as const).map((v) => (
          <label key={v} className={styles.choice}>
            <input type="radio" name="summary" checked={value.summary === v} onChange={() => onChange({ summary: v })} />
            <span>{t(`settings.summary.${v}`)}<small>{t(`settings.summary.${v}Help`)}</small></span>
          </label>
        ))}
      </fieldset>
      <fieldset className={styles.fs}>
        <legend className={styles.kicker}>{t("settings.notifications")}</legend>
        <p className={styles.help}>{t("settings.notificationsHelp")}</p>
        <div className={styles.row}>
          {(["daily", "none"] as const).map((v) => (
            <label key={v} className={styles.choice}>
              <input type="radio" name="notify" checked={value.notify === v} onChange={() => onChange({ notify: v })} />
              <span>{t(`settings.notify.${v}`)}</span>
            </label>
          ))}
        </div>
        <div className={styles.row}>
          {(["push"] as const).map((k) => (
            <label key={k} className={styles.choice}>
              <input type="checkbox" checked={value[k]} onChange={(e) => onChange({ [k]: e.target.checked })} />
              <span>{t(`settings.notify.${k}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className={styles.comingSoon}>{t("settings.comingSoon")}</p>
    </div>
  );
}

// Merges desktop 538:352 / 610:439 and mobile 178:1138 (SPEC 7.6).
export function SettingsPage() {
  const { t, settingsApi } = useApp();
  const { settings, update, reset } = settingsApi;
  const desktop = useIsDesktop();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Settings>(settings);
  const [saved, setSaved] = useState(false);
  useEffect(() => setDraft(settings), [settings]);

  const rerun = (
    <ControlButton variant="outline" onClick={() => navigate("/onboarding")}>{t("settings.onboarding")}</ControlButton>
  );

  if (!desktop) {
    // Mobile auto-saves.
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
        <details className={`${styles.settingsCard} ${styles.advanced}`}>
          <summary className={styles.legendLike}>{t("settings.advanced")}</summary>
          <DebugSettings value={settings} onChange={update} />
        </details>
        <p className={styles.saved} role="status">✓ {t("settings.autosave")}</p>
        {rerun}
      </div>
    );
  }

  const patch = (p: Partial<Settings>) => { setSaved(false); setDraft((d) => ({ ...d, ...p })); };
  return (
    <PaperStack className={styles.sheetPage}>
      <p className={styles.kicker}>{t("settings.kicker")}</p>
      <h1 className={styles.dTitle}>{t("settings.title")}</h1>
      <hr className={styles.rule} />
      <ComingSoon value={draft} onChange={patch} />
      <div className={styles.twoCol}>
        <div className={styles.fs}>
          <h2 className={styles.kicker}>{t("settings.language").toUpperCase()}</h2>
          <p className={styles.help}>{t("settings.languageHelp")}</p>
          <LanguageButtons value={draft.lang} onChange={(lang) => patch({ lang })} />
          <div className={styles.spacer} />
          {rerun}
        </div>
        <div className={styles.fs}>
          <h2 className={styles.kicker}>{t("settings.reading")}</h2>
          <ReadingSettings value={draft} onChange={patch} />
        </div>
      </div>
      <details className={styles.advanced}>
        <summary className={styles.kicker}>{t("settings.advanced").toUpperCase()}</summary>
        <div className={styles.twoCol}>
          <div className={styles.fs}>
            <DebugSettings value={draft} onChange={patch} />
          </div>
        </div>
      </details>
      <div className={styles.actions}>
        {saved && <span role="status" className={styles.savedInline}>✓ {t("settings.saved")}</span>}
        <ControlButton onClick={() => { reset(); setDraft(defaultSettings()); setSaved(true); }}>{t("settings.restore")}</ControlButton>
        <ControlButton state="selected" onClick={() => { update(draft); setSaved(true); }}>{t("settings.save")}</ControlButton>
      </div>
    </PaperStack>
  );
}
