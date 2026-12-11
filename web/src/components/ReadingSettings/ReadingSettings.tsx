import type { Settings } from "../../state/settings";
import { useApp } from "../../state/AppContext";
import { ControlButton } from "../ControlButton/ControlButton";
import { ReadingPreview } from "../ReadingPreview/ReadingPreview";
import { StopSlider } from "../StopSlider/StopSlider";
import styles from "./ReadingSettings.module.css";

// Figma: Reading settings 275:391 (mobile settings 178:1138 + onboarding reading settings).
export function ReadingSettings({ value, onChange, compact = false }: {
  value: Settings; onChange: (patch: Partial<Settings>) => void; compact?: boolean;
}) {
  const { t } = useApp();
  return (
    <div className={styles.group}>
      <StopSlider
        id="text-size"
        label={t("settings.textSize")}
        value={value.textSize}
        onChange={(v) => onChange({ textSize: v })}
        options={[
          { value: "standard", label: t("settings.size.standard") },
          { value: "large", label: t("settings.size.large") },
          { value: "xlarge", label: t("settings.size.xlarge") },
        ]}
      />
      {!compact && (
        <StopSlider
          id="line-spacing"
          label={t("settings.lineSpacing")}
          value={value.lineSpacing}
          onChange={(v) => onChange({ lineSpacing: v })}
          options={[
            { value: "comfortable", label: t("settings.spacing.comfortable") },
            { value: "spacious", label: t("settings.spacing.spacious") },
          ]}
        />
      )}
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>{t("settings.font")}</legend>
        <div className={styles.row}>
          {(["standard", "lexend"] as const).map((f) => (
            <ControlButton key={f} state={value.font === f ? "selected" : "default"} aria-pressed={value.font === f} onClick={() => onChange({ font: f })} className={styles.flex}>
              <span style={f === "lexend" ? { fontFamily: "Lexend, sans-serif" } : undefined}>{t(`settings.font.${f}`)}</span>
              {value.font === f && <span aria-hidden="true">✓</span>}
            </ControlButton>
          ))}
        </div>
        <p className={styles.help}>{t("settings.fontHelp")}</p>
      </fieldset>
      {!compact && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>{t("settings.colorBlind")}</legend>
          <div className={styles.row}>
            {([false, true] as const).map((on) => (
              <ControlButton key={String(on)} state={value.colorBlind === on ? "selected" : "default"} aria-pressed={value.colorBlind === on} onClick={() => onChange({ colorBlind: on })} className={styles.flex}>
                {t(on ? "settings.on" : "settings.off")}
                {value.colorBlind === on && <span aria-hidden="true">✓</span>}
              </ControlButton>
            ))}
          </div>
          <p className={styles.help}>{t("settings.colorBlindHelp")}</p>
        </fieldset>
      )}
      <ReadingPreview settings={value} label={t("settings.preview")} text={t("settings.previewText")} />
    </div>
  );
}
