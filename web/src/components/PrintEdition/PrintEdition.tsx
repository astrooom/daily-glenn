import { longDate } from "../../lib/dates";
import { useApp } from "../../state/AppContext";
import styles from "./PrintEdition.module.css";

// Print preview state 538:1115: masthead, headline + summary + sources per story, no navigation.
export function PrintEdition() {
  const { t, lang, stories, activeDate } = useApp();
  if (!activeDate || !stories.length) return null;
  return (
    <section className={`${styles.print} print-edition`} aria-hidden="true">
      <p className={styles.masthead}>THE DAILY GLENN</p>
      <p className={styles.date}>{t("print.title", { date: longDate(activeDate, lang) })}</p>
      {stories.map((s) => (
        <article key={s.id} className={styles.story}>
          <h2>{s[lang].headline}</h2>
          <p>{s[lang].summary}</p>
          <p className={styles.sources}>{t("print.sources")}: {s.sources.map((x) => x.outlet).filter((v, i, a) => a.indexOf(v) === i).join(", ")}</p>
        </article>
      ))}
    </section>
  );
}
