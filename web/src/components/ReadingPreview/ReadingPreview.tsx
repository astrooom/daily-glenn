import type { CSSProperties } from "react";
import type { Settings } from "../../state/settings";
import styles from "./ReadingPreview.module.css";

const SCALE = { standard: 1, large: 1.15, xlarge: 1.3 } as const;

// Figma: Live reading preview 275:388. Reflects the (possibly unsaved) settings instantly.
export function ReadingPreview({ settings, label, text }: { settings: Settings; label: string; text: string }) {
  const style = {
    "--font-scale": SCALE[settings.textSize],
    "--line-scale": settings.lineSpacing === "spacious" ? 1.3 : 1,
    fontFamily: settings.font === "lexend" ? "Lexend, system-ui, sans-serif" : undefined,
    letterSpacing: settings.font === "lexend" ? "0.02em" : undefined,
  } as CSSProperties;
  return (
    <div className={styles.preview} style={style} aria-live="polite">
      <p className={styles.label}>{label}</p>
      <p className={styles.text}>{text}</p>
    </div>
  );
}
