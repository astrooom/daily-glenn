import { useApp } from "../../state/AppContext";
import styles from "./ProgressDots.module.css";

/** Desktop: "3 of 12 articles read" + dots (538:123) + position "4 / 12". Filled = read, ring = current.
 *  With onSelect the dots are buttons that jump to that story. */
export function ProgressDots({ total, current, readCount, readIds, ids, onSelect }: {
  total: number; current: number; readCount: number; readIds: Set<string>; ids: string[]; onSelect?: (i: number) => void;
}) {
  const { t } = useApp();
  return (
    <div className={styles.row}>
      <span className={styles.text}>{t("reader.progress", { read: readCount, total })}</span>
      <span className={styles.dots} aria-hidden={onSelect ? undefined : true}>
        {ids.slice(0, 40).map((id, i) => {
          const cls = `${styles.dot} ${readIds.has(id) ? styles.read : ""} ${i === current ? styles.current : ""}`;
          return onSelect ? (
            <button key={id} type="button" className={styles.hit} onClick={() => onSelect(i)}
              aria-label={t("reader.goto", { n: i + 1 })} aria-current={i === current ? "true" : undefined}>
              <span className={cls} />
            </button>
          ) : <span key={id} className={cls} />;
        })}
      </span>
      <span className={styles.position}>{t("reader.counter", { n: current + 1, total })}</span>
    </div>
  );
}

/** Mobile: one bar per story + "1 / 3" (450:860). Every story has its own bar, so the lit bar moves
 *  along as you read (a sliding window looked stuck). Bars are buttons that jump to that story. */
export function Pager({ total, current, onSelect }: { total: number; current: number; onSelect?: (i: number) => void }) {
  const { t } = useApp();
  return (
    <div className={styles.pager}>
      <span className={styles.bars}>
        {Array.from({ length: total }, (_, i) => (
          <button key={i} type="button" className={styles.barHit} onClick={() => onSelect?.(i)} disabled={!onSelect}
            aria-label={t("reader.goto", { n: i + 1 })} aria-current={i === current ? "true" : undefined}>
            <span className={`${styles.bar} ${i === current ? styles.barOn : ""}`} />
          </button>
        ))}
      </span>
      {/* current === total is the "all caught up" card after the last story: no number for it. */}
      <span className={styles.counter}>{t("reader.counter", { n: Math.min(current + 1, total), total })}</span>
    </div>
  );
}
