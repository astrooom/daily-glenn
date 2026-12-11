import styles from "./SourceBadge.module.css";

// Outlet badge: coloured square + short text; always carries text, never colour alone (SPEC 7.6).
export function SourceBadge({ short, color = "blue" }: { short: string; color?: string }) {
  return <span className={`${styles.badge} ${styles[color] ?? styles.blue}`} aria-hidden="true">{short}</span>;
}
