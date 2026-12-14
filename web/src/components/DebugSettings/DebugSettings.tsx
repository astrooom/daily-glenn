import { useEffect, useState } from "react";
import { RANKING } from "../../lib/ranking.config";
import { useApp } from "../../state/AppContext";
import type { Settings } from "../../state/settings";
import { ControlButton } from "../ControlButton/ControlButton";
import styles from "../ReadingSettings/ReadingSettings.module.css";

const DEFAULT_MIN = RANKING.NATIONAL_MIN_SCORE;

/** Debug switch (score breakdown on every card) and the points a story needs to be shown. */
export function DebugSettings({ value, onChange }: { value: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const { t, lang } = useApp();
  // Keep the typed text, so "2." or an empty field can be edited without jumping back.
  const [text, setText] = useState(String(value.minScore));
  useEffect(() => setText((cur) => (Number(cur.replace(",", ".")) === value.minScore ? cur : String(value.minScore))), [value.minScore]);
  const fmt = new Intl.NumberFormat(lang === "sv" ? "sv-SE" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const onText = (raw: string) => {
    setText(raw);
    if (raw.trim() === "") return onChange({ minScore: DEFAULT_MIN });
    const n = Number(raw.replace(",", "."));
    if (Number.isFinite(n) && n >= 0 && n <= 10) onChange({ minScore: Math.round(n * 10) / 10 });
  };

  return (
    <div className={styles.group}>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>{t("settings.debugScores")}</legend>
        <div className={styles.row}>
          {([false, true] as const).map((on) => (
            <ControlButton key={String(on)} state={value.debugScores === on ? "selected" : "default"} aria-pressed={value.debugScores === on}
              onClick={() => onChange({ debugScores: on })} className={styles.flex}>
              {t(on ? "settings.on" : "settings.off")}
              {value.debugScores === on && <span aria-hidden="true">✓</span>}
            </ControlButton>
          ))}
        </div>
        <p className={styles.help}>{t("settings.debugScoresHelp")}</p>
      </fieldset>
      <div className={styles.fieldset}>
        <label className={styles.legend} htmlFor="min-score">{t("settings.minScore")}</label>
        <input id="min-score" className={styles.number} type="text" inputMode="decimal" autoComplete="off"
          value={text} placeholder={fmt.format(DEFAULT_MIN)} onChange={(e) => onText(e.target.value)}
          onBlur={() => setText(String(value.minScore))} aria-describedby="min-score-help" />
        <p id="min-score-help" className={styles.help}>{t("settings.minScoreHelp", { default: fmt.format(DEFAULT_MIN) })}</p>
      </div>
    </div>
  );
}
