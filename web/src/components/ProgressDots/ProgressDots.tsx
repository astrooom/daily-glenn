import { useApp } from "../../state/AppContext";
import styles from "./ProgressDots.module.css";

/** Desktop: "3 of 12 articles read" + dots (538:123) + position "4 / 12". Filled = read, ring = current. */
export function ProgressDots({ total, current, readCount, readIds, ids }: {
  total: number; current: number; readCount: number; readIds: Set<string>; ids: string[];
}) {
  const { t } = useApp();
  return (
    <div className={styles.row}>
      <span className={styles.text}>{t("reader.progress", { read: readCount, total })}</span>
      <span className={styles.dots} aria-hidden="true">
        {ids.slice(0, 40).map((id, i) => (
          <span key={id} className={`${styles.dot} ${readIds.has(id) ? styles.read : ""} ${i === current ? styles.current : ""}`} />
        ))}
      </span>
      <span className={styles.position}>{t("reader.counter", { n: current + 1, total })}</span>
    </div>
  );
}

/** Mobile: bars + "1 / 3" (450:860). Long editions show a window of bars around the current card. */
export function Pager({ total, current }: { total: number; current: number }) {
  const { t } = useApp();
  const max = 9;
  const start = Math.max(0, Math.min(current - Math.floor(max / 2), total - max));
  const idx = Array.from({ length: Math.min(total, max) }, (_, i) => start + i);
  return (
    <div className={styles.pager}>
      <span className={styles.bars} aria-hidden="true">
        {idx.map((i) => <span key={i} className={`${styles.bar} ${i === current ? styles.barOn : ""}`} />)}
      </span>
      <span className={styles.counter}>{t("reader.counter", { n: current + 1, total })}</span>
    </div>
  );
}
