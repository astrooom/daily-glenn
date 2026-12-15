import styles from "../SegmentedControl/SegmentedControl.module.css";

/** One MORE switch per topic (D-017): on = more of this topic, off = no preference. It must read as
 *  a button when off too: own border, raised edge and a "+" sign. "On" uses border + fill + weight + ✓,
 *  never colour alone. */
export function MoreToggle({ on, label, text, onChange, size = "md" }: {
  on: boolean; label: string; text: string; onChange: (on: boolean) => void; size?: "sm" | "md";
}) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} onClick={() => onChange(!on)}
      className={`${styles.segment} ${styles.toggle} ${styles[size]} ${on ? styles.checked : ""}`}>
      <span aria-hidden="true" className={styles.tick}>{on ? "✓" : "+"}</span>
      {text}
    </button>
  );
}
