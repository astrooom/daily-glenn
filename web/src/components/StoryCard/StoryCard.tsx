import { Link } from "react-router-dom";
import type { Story } from "../../lib/types";
import { storyLabel } from "../../lib/topics";
import { VT } from "../../lib/viewTransition";
import { useApp } from "../../state/AppContext";
import { Icon } from "../Icon/Icon";
import { ScoreDebug } from "../ScoreDebug/ScoreDebug";
import { SourceList } from "../SourceList/SourceList";
import styles from "./StoryCard.module.css";

// Figma: desktop card content in 538:123; mobile Website / Story card 275:326/333/340 + Story summary 275:321
export function StoryCard({ story, layout, progress, storyHref, onOpen, morph = false }: {
  story: Story; layout: "desktop" | "mobile"; progress?: React.ReactNode; storyHref: string;
  /** Open via the reader (marks read, animates); the href still works for new tabs. */
  onOpen?: () => void;
  /** This card is the one that morphs into the story page. */
  morph?: boolean;
}) {
  const { t, lang, settingsApi } = useApp();
  const debug = settingsApi.settings.debugScores ? <ScoreDebug story={story} /> : null;
  const text = story[lang];
  const label = storyLabel(story, lang, t("card.local"));
  const kickerVT = morph ? { viewTransitionName: VT.kicker } : undefined;
  const titleVT = morph ? { viewTransitionName: VT.title } : undefined;
  const bodyVT = morph ? { viewTransitionName: VT.cardBody } : undefined;
  const readLink = (
    <Link to={storyHref} className={styles.readMore} draggable={false}
      onClick={(e) => { if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); onOpen(); }}>
      {t("reader.open")} <Icon name="arrowRight" size={18} />
    </Link>
  );

  if (layout === "desktop") {
    return (
      <article className={styles.desktop} aria-labelledby={`h-${story.id}`} style={bodyVT}>
        <div className={styles.main}>
          <p className={styles.label} style={kickerVT}>{label}</p>
          <h2 id={`h-${story.id}`} className={styles.headline} style={titleVT}>{text.headline}</h2>
          {progress && <div className={styles.progress}>{progress}</div>}
          <p className={styles.summary}>{text.summary || t("story.fallback")}</p>
          {debug}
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
    <article className={styles.mobile} aria-labelledby={`h-${story.id}`} style={bodyVT}>
      {story.image?.url && (
        <figure className={styles.figure}>
          <img src={story.image.url} alt="" loading="lazy" draggable={false} referrerPolicy="no-referrer" />
          <figcaption>{t("card.photo", { credit: story.image.credit })}</figcaption>
        </figure>
      )}
      <div className={styles.body}>
        <p className={styles.mLabel} style={kickerVT}>{label}</p>
        <h2 id={`h-${story.id}`} className={styles.mHeadline} style={titleVT}>{text.headline}</h2>
        <p className={styles.mSummary}>{text.summary || t("story.fallback")}</p>
        {debug}
        {readLink}
      </div>
    </article>
  );
}
