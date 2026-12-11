import { useSearchParams } from "react-router-dom";
import { NewsCardShuffle } from "../components/NewsCardShuffle/NewsCardShuffle";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { EDITION_TIME, longDate, stockholmDate } from "../lib/dates";
import styles from "./pages.module.css";
import { Status } from "./Status";
import { useEditionRoute } from "./useEditionRoute";

export function EditionPage() {
  const { t, lang, status, stories, activeDate, edition } = useEditionRoute();
  const desktop = useIsDesktop();
  const [search, setSearch] = useSearchParams();
  const today = stockholmDate();

  if (status !== "ready" || !activeDate || !edition) return <Status />;

  const index = Math.min(Number(search.get("card") ?? 0) || 0, Math.max(0, stories.length - 1));
  const setIndex = (i: number) => setSearch((p) => { p.set("card", String(i)); return p; }, { replace: true });
  const isToday = activeDate === today;
  const notice = !isToday && (
    <p className={styles.notice} role="note">
      {t("edition.olderNotice", { date: longDate(activeDate, lang), time: EDITION_TIME })}
    </p>
  );
  const shuffle = (
    <NewsCardShuffle
      stories={stories}
      index={index}
      setIndex={setIndex}
      date={activeDate}
      layout={desktop ? "desktop" : "mobile"}
      storyHref={(id) => `/story/${id}?date=${activeDate}&card=${index}`}
      doneHref={`/done?date=${activeDate}`}
    />
  );

  if (desktop) {
    return (
      <div className={styles.readerDesktop}>
        <h1 className="visually-hidden">{isToday ? t("today.title") : t("today.titlePast", { date: longDate(activeDate, lang) })}</h1>
        {edition.sample && <p className={styles.notice}>{t("edition.sample")}</p>}
        {notice}
        {shuffle}
      </div>
    );
  }
  return (
    <div className={styles.page}>
      <h1 className={styles.mTitle}>{isToday ? t("today.title") : t("today.titlePast", { date: longDate(activeDate, lang) })}</h1>
      <p className={styles.mIntro}>{t("today.subtitle", { count: stories.length })}</p>
      {edition.sample && <p className={styles.notice}>{t("edition.sample")}</p>}
      {notice}
      {shuffle}
    </div>
  );
}
