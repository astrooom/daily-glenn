import styles from "./StopSlider.module.css";

// Figma: Text size slider 275:356 / Line spacing slider 275:374. A native range input, so it's keyboard
// and screen-reader friendly, styled as a track with stops.
export function StopSlider<V extends string>({ id, label, value, options, onChange }: {
  id: string; label: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void;
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className={styles.slider}>
      <div className={styles.head}>
        <label htmlFor={id} className={styles.label}>{label}</label>
        <span className={styles.current} aria-hidden="true">{options[idx].label}</span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={options.length - 1}
        step={1}
        value={idx}
        aria-valuetext={options[idx].label}
        onChange={(e) => onChange(options[Number(e.target.value)].value)}
        className={styles.range}
        style={{ ["--stops" as string]: options.length - 1 }}
      />
      <div className={styles.ticks} aria-hidden="true">
        {options.map((o) => <span key={o.value}>{o.label}</span>)}
      </div>
    </div>
  );
}
