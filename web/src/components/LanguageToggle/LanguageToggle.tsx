import { useApp } from "../../state/AppContext";
import styles from "./LanguageToggle.module.css";

// Utility bar "EN | SV" (538:123) and Language EN/SV 275:894 / 275:899.
export function LanguageToggle() {
  const { t, lang, settingsApi } = useApp();
  return (
    <div className={styles.toggle} role="group" aria-label={t("util.language")}>
      {(["en", "sv"] as const).map((l, i) => (
        <span key={l} className={styles.item}>
          {i > 0 && <span className={styles.sep} aria-hidden="true">|</span>}
          <button
            type="button"
            lang={l}
            className={`${styles.btn} ${lang === l ? styles.on : ""}`}
            aria-pressed={lang === l}
            aria-label={l === "en" ? "EN, English" : "SV, Svenska"}
            onClick={() => settingsApi.update({ lang: l })}
          >
            {l.toUpperCase()}
          </button>
        </span>
      ))}
    </div>
  );
}
