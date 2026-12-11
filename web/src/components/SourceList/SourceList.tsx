import { dateTime } from "../../lib/dates";
import type { Source } from "../../lib/types";
import { useApp } from "../../state/AppContext";
import { Icon } from "../Icon/Icon";
import { SourceBadge } from "../SourceBadge/SourceBadge";
import styles from "./SourceList.module.css";

/** Desktop "SOURCES" column (538:123) and the full-story Source box (178:1026). */
export function SourceList({ sources, variant = "column" }: { sources: Source[]; variant?: "column" | "box" }) {
  const { t, lang } = useApp();
  return (
    <ol className={`${styles.list} ${styles[variant]}`}>
      {sources.map((s, i) => {
        const when = dateTime(s.published_at, lang);
        return (
          <li key={s.url} className={styles.item}>
            {variant === "column" && <span className={styles.num} aria-hidden="true">{i + 1}</span>}
            <SourceBadge short={s.short} color={s.badge_color} />
            <a
              className={styles.link}
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("story.external", { outlet: s.outlet, title: s.title })}
            >
              <span className={styles.outlet}>{s.outlet}</span>
              {variant === "box" && <span className={styles.title}>{s.title}</span>}
              {variant === "box" && <span className={styles.time}>{when.date} · {when.time}</span>}
            </a>
            <Icon name="external" size={20} className={styles.ext} />
          </li>
        );
      })}
    </ol>
  );
}
