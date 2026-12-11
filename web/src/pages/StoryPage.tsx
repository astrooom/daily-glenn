import { useEffect, useRef } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon/Icon";
import { PaperStack } from "../components/PaperStack/PaperStack";
import { morph, VT } from "../lib/viewTransition";
import { SourceList } from "../components/SourceList/SourceList";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { useReadState } from "../hooks/useReadState";
import { dateTime, EDITION_TIME, shortDate } from "../lib/dates";
import { storyLabel } from "../lib/topics";
import styles from "./pages.module.css";
import { Status } from "./Status";
import { editionPath, useEditionRoute } from "./useEditionRoute";

// Figma: full story 178:1026 / 178:1083 / 178:1102. Swipe down, Back or Esc returns (SPEC 7.3).
export function StoryPage() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const { t, lang, status, stories, edition, activeDate, defaultDate } = useEditionRoute();
  const desktop = useIsDesktop();
  const navigate = useNavigate();
  const { markRead } = useReadState(activeDate);
  const story = stories.find((s) => s.id === id) ?? edition?.stories.find((s) => s.id === id);
  const back = `${editionPath(activeDate, defaultDate)}?card=${search.get("card") ?? 0}`;
  const touch = useRef<{ y: number; x: number } | null>(null);

  const goBack = () => morph("back", () => navigate(back));
  useEffect(() => { if (story) markRead(story.id); }, [story, markRead]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") goBack(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, back]);

  if (status !== "ready") return <Status />;
  if (!story || !activeDate) return <p className={styles.status}>{t("story.notFound")} <Link to="/">{t("story.back")}</Link></p>;

  const text = story[lang];
  const first = dateTime(story.first_published, lang);
  const body = (
    <article
      className={styles.story}
      aria-labelledby="story-title"
      style={{ viewTransitionName: VT.storyBody }}
      onPointerDown={(e) => { touch.current = { y: e.clientY, x: e.clientX }; }}
      onPointerUp={(e) => {
        const s = touch.current; touch.current = null;
        // Swipe down from the top of the page returns to the stack.
        if (s && window.scrollY <= 0 && e.clientY - s.y > 120 && Math.abs(e.clientX - s.x) < 60) goBack();
      }}
    >
      <Link to={back} className={styles.back} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); goBack(); }}><Icon name="prev" size={18} /> {t("story.back")}</Link>
      <p className={styles.kicker} style={{ viewTransitionName: VT.kicker }}>{storyLabel(story, lang, t("card.local"))}</p>
      <h1 id="story-title" className={styles.storyTitle} style={{ viewTransitionName: VT.title }}>{text.headline}</h1>
      <p className={styles.meta}>{t("story.morningEdition", { date: shortDate(activeDate, lang), time: EDITION_TIME })}</p>
      {story.image?.url && (
        <figure className={styles.storyFigure}>
          <img src={story.image.url} alt="" referrerPolicy="no-referrer" />
          <figcaption>{t("card.photo", { credit: story.image.credit })}</figcaption>
        </figure>
      )}
      {story.fallback ? (
        <p className={styles.para}>{t("story.fallback")}</p>
      ) : (
        <>
          <h2 className={styles.h2}>{t("story.whatHappened")}</h2>
          <p className={styles.para}>{text.summary}</p>
          <h2 className={styles.h2}>{t("story.forYou")}</h2>
          <p className={styles.para}>{text.framing}</p>
        </>
      )}
      <section className={styles.sourceBox} aria-labelledby="src-h">
        <h2 id="src-h" className={styles.boxTitle}>{story.sources.length > 1 ? t("story.sources") : t("story.source")}</h2>
        <SourceList sources={story.sources} variant="box" />
        <p className={styles.boxMeta}>{t("story.firstPublished", first)}</p>
        {story.single_source && <p className={styles.boxMeta}>{t("story.singleSource")}</p>}
      </section>
    </article>
  );
  const sheet = { viewTransitionName: VT.sheet };
  return desktop
    ? <PaperStack className={styles.storyStack} style={sheet}>{body}</PaperStack>
    : <div className={styles.page} style={sheet}>{body}</div>;
}
