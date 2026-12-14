import styles from "../SegmentedControl/SegmentedControl.module.css";

/** One MORE switch per topic (D-017): on = more of this topic, off = no preference. Styled like the
 *  segmented control it replaces; "on" uses border + fill + weight + ✓, never colour alone. */
export function MoreToggle({ on, label, text, onChange, size = "md" }: {
  on: boolean; label: string; text: string; onChange: (on: boolean) => void; size?: "sm" | "md";
}) {
  return (
    <span className={`${styles.group} ${styles[size]}`}>
      <button type="button" aria-pressed={on} aria-label={label} onClick={() => onChange(!on)}
        className={`${styles.segment} ${styles.toggle} ${on ? styles.checked : ""}`}>
        {on && <span aria-hidden="true" className={styles.tick}>✓</span>}
        {text}
      </button>
    </span>
  );
}
