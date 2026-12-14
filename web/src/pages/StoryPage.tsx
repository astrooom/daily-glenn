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
  const pos = stories.findIndex((s) => s.id === id);
  const cardParam = pos >= 0 ? pos : Number(search.get("card") ?? 0) || 0;
  const back = `${editionPath(activeDate, defaultDate)}?card=${cardParam}`;
  const prevStory = pos > 0 ? stories[pos - 1] : undefined;
  const nextStory = pos >= 0 ? stories[pos + 1] : undefined;
  // → past the last story leads to "You're all caught up", like the card stack.
  const step = (dir: "next" | "prev") => {
    const to = dir === "next" ? nextStory : prevStory;
    if (!to && dir === "prev") return;
    if (!to) return navigate(`/done?date=${activeDate}`);
    morph(dir, () => navigate(`/story/${to.id}?date=${activeDate}&card=${pos + (dir === "next" ? 1 : -1)}`, { replace: true }));
  };
  const touch = useRef<{ y: number; x: number } | null>(null);

  const goBack = () => morph("back", () => navigate(back));
  useEffect(() => { if (story) markRead(story.id); }, [story, markRead]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "Escape") goBack();
      else if (e.key === "ArrowRight") { e.preventDefault(); step("next"); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); step("prev"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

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
        // Sideways swipe: ← for the next story, → for the previous one (same directions as the card stack).
        else if (s && e.pointerType !== "mouse" && Math.abs(e.clientX - s.x) > 80 && Math.abs(e.clientY - s.y) < 50) step(e.clientX < s.x ? "next" : "prev");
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
      {pos >= 0 && (
        <nav className={styles.storyNav} aria-label={t("reader.position", { n: pos + 1, total: stories.length })}>
          <button type="button" className={styles.storyNavBtn} onClick={() => step("prev")} disabled={!prevStory}>
            <Icon name="prev" size={18} /> {t("story.prev")}
          </button>
          <span className={styles.storyNavPos}>{t("reader.counter", { n: pos + 1, total: stories.length })}</span>
          <button type="button" className={styles.storyNavBtn} onClick={() => step("next")}>
            {t("story.next")} <Icon name="next" size={18} />
          </button>
        </nav>
      )}
      {desktop && <p className={styles.storyKeys}>{t("story.keys")}</p>}
    </article>
  );
  const sheet = { viewTransitionName: VT.sheet };
  return desktop
    ? <PaperStack className={styles.storyStack} style={sheet}>{body}</PaperStack>
    : <div className={styles.page} style={sheet}>{body}</div>;
}
