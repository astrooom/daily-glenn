import { Link } from "react-router-dom";
import type { Story } from "../../lib/types";
import { storyLabel } from "../../lib/topics";
import { useApp } from "../../state/AppContext";
import { Icon } from "../Icon/Icon";
import { SourceList } from "../SourceList/SourceList";
import styles from "./StoryCard.module.css";

// Figma: desktop card content in 538:123; mobile Website / Story card 275:326/333/340 + Story summary 275:321
export function StoryCard({ story, layout, progress, storyHref }: {
  story: Story; layout: "desktop" | "mobile"; progress?: React.ReactNode; storyHref: string;
}) {
  const { t, lang } = useApp();
  const text = story[lang];
  const label = storyLabel(story, lang, t("card.local"));
  const readLink = (
    <Link to={storyHref} className={styles.readMore} draggable={false}>
      {t("reader.open")} <Icon name="arrowRight" size={18} />
    </Link>
  );

  if (layout === "desktop") {
    return (
      <article className={styles.desktop} aria-labelledby={`h-${story.id}`}>
        <div className={styles.main}>
          <p className={styles.label}>{label}</p>
          <h2 id={`h-${story.id}`} className={styles.headline}>{text.headline}</h2>
          {progress && <div className={styles.progress}>{progress}</div>}
          <p className={styles.summary}>{text.summary || t("story.fallback")}</p>
          {readLink}
        </div>
        <aside className={styles.sources} aria-label={t("story.sources")}>
          <p className={styles.label}>{t("story.sources").toUpperCase()}</p>
          <SourceList sources={story.sources} />
        </aside>
      </article>
    );
  }

  return (
    <article className={styles.mobile} aria-labelledby={`h-${story.id}`}>
      {story.image?.url && (
        <figure className={styles.figure}>
          <img src={story.image.url} alt="" loading="lazy" draggable={false} referrerPolicy="no-referrer" />
          <figcaption>{t("card.photo", { credit: story.image.credit })}</figcaption>
        </figure>
      )}
      <div className={styles.body}>
        <p className={styles.mLabel}>{label}</p>
        <h2 id={`h-${story.id}`} className={styles.mHeadline}>{text.headline}</h2>
        <p className={styles.mSummary}>{text.summary || t("story.fallback")}</p>
        {readLink}
      </div>
    </article>
  );
}
