import styles from "./SegmentedControl.module.css";

export interface Segment<V extends string> { value: V; label: string }

/** LESS/MORE segmented control (538:289, 275:431…). Selected = border + fill + weight + ✓, never colour alone. */
export function SegmentedControl<V extends string>({ name, label, value, options, onChange, size = "md" }: {
  name: string; label: string; value?: V; options: Segment<V>[]; onChange: (v: V) => void; size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`${styles.group} ${styles[size]}`}>
      {options.map((o) => {
        const checked = o.value === value;
        return (
          <label key={o.value} className={`${styles.segment} ${checked ? styles.checked : ""}`}>
            <input type="radio" name={name} value={o.value} checked={checked} onChange={() => onChange(o.value)} className={styles.input} />
            {checked && <span aria-hidden="true" className={styles.tick}>✓</span>}
            {o.label}
          </label>
        );
      })}
    </div>
  );
}
