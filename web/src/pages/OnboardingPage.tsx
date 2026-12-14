import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ControlButton } from "../components/ControlButton/ControlButton";
import { Icon } from "../components/Icon/Icon";
import { LanguageToggle } from "../components/LanguageToggle/LanguageToggle";
import shuffle from "../components/NewsCardShuffle/NewsCardShuffle.module.css";
import { Pile, pileReserve } from "../components/PaperStack/Pile";
import { PaperStack } from "../components/PaperStack/PaperStack";
import { useCardDeck } from "../components/NewsCardShuffle/useCardDeck";
import { pilePose } from "../components/PaperStack/Pile";
import { Pager } from "../components/ProgressDots/ProgressDots";
import { ReadingSettings } from "../components/ReadingSettings/ReadingSettings";
import { SegmentedControl } from "../components/SegmentedControl/SegmentedControl";
import { useIsDesktop, useReducedMotion } from "../hooks/useMediaQuery";
import { KEYS, useStored } from "../lib/storage";
import { TOPICS } from "../lib/topics";
import { useApp } from "../state/AppContext";
import styles from "./onboarding.module.css";

// Lofi 2 onboarding 178:1984, built from the reader's parts so it looks and works like the rest of the
// site: the same header, paper card (paper stack on desktop), bars, ← → arrows and keys, and the same
// Less/More control as News preferences. Shown once; restart it from Settings → Advanced settings.
export function OnboardingPage() {
  const { t, lang, prefsApi, settingsApi } = useApp();
  const { prefs, setPref } = prefsApi;
  const [, setOnboarded] = useStored<boolean>(KEYS.onboarded, false);
  const navigate = useNavigate();
  const desktop = useIsDesktop();
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const [rsOpen, setRsOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const total = TOPICS.length;
  const done = step >= total;

  const finish = () => { setOnboarded(true); navigate("/"); };
  const prev = () => setStep((s) => Math.max(0, s - 1));
  // Same card-stack motion as the reader: the next topic lies underneath while dragging, two layers move.
  // Index `total` is the summary ("ready") page, which replaces the stack.
  const { cardRef, ghostRef, ghost, peekIndex, hasPeek, handlers, commit, goTo } = useCardDeck({
    index: step, setIndex: setStep, last: total, layout: desktop ? "desktop" : "mobile", reduced,
  });

  useEffect(() => { headingRef.current?.focus(); }, [done]);
  // ← → move between categories, like the reader.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (rsOpen || e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "ArrowRight" && !done) { e.preventDefault(); commit("next"); }
      else if (e.key === "ArrowLeft" && step > 0) { e.preventDefault(); if (done) prev(); else commit("prev"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const header = (
    <header className={styles.header}>
      <div className={styles.brandBlock}>
        <p className={styles.brand}>{t("app.wordmark")}</p>
        <p className={styles.subtitle}>{t("drawer.subtitle")}</p>
      </div>
      <div className={styles.headerTools}>
        <span className={styles.langLabel}>{t("onb.language")}</span>
        <LanguageToggle />
        <button type="button" className={styles.skip} onClick={finish}>{t("onb.skip")}</button>
      </div>
    </header>
  );

  const rsButton = (
    <ControlButton variant="outline" onClick={() => setRsOpen(true)} aria-haspopup="dialog">
      <span aria-hidden="true">Aa</span> {t("onb.readingSettings")}
    </ControlButton>
  );

  /** Topic card i. `top` is the live card; others are inert copies for the drag peek and the transition. */
  const card = (i: number, top = false) => {
    const topic = TOPICS[i];
    if (!topic) return <div className={styles.cardBody} />; // what lies under the last topic: the end of the stack
    const body = (
    <div className={styles.cardBody}>
      <p className={styles.kicker}>{t("onb.progress", { n: i + 1, total })}</p>
      <h2 className={styles.topic}>{topic[lang]}</h2>
      <p className={styles.desc}>{t(`topic.${topic.key}.desc`)}</p>
      <div className={styles.examples}>
        <p className={styles.exLabel}>{t("onb.examples")}</p>
        <ul className={styles.exList}>
          {[1, 2, 3].map((n) => <li key={n}>{t(`topic.${topic.key}.ex${n}`)}</li>)}
        </ul>
      </div>
      <div className={styles.choose}>
        <SegmentedControl
          name={`onb-${topic.key}${top ? "" : "-copy"}`}
          label={t("prefs.groupLabel", { topic: topic[lang] })}
          value={prefs[topic.key]}
          options={[{ value: "less", label: t("prefs.less") }, { value: "more", label: t("prefs.more") }]}
          onChange={(p) => setPref(topic.key, p)}
        />
      </div>
    </div>
    );
    return desktop ? body : <div className={styles.mCard}>{body}</div>;
  };

  const nextLabel = step === total - 1 ? t("onb.finish") : t("onb.nextTopic");
  const topicStep = (
    <section aria-labelledby="onb-title" className={styles.body}>
      <h1 id="onb-title" ref={headingRef} tabIndex={-1} className={styles.title}>{t("onb.title")}</h1>
      <p className={styles.intro}>{t("onb.intro")}</p>
      <Pager total={total} current={step} onSelect={goTo} />
      {desktop ? (
        <div className={shuffle.desktop}>
          <button type="button" className={shuffle.arrow} onClick={() => commit("prev")} disabled={step === 0} aria-label={t("onb.prevTopic")}>
            <Icon name="prev" />
          </button>
          <PaperStack ref={cardRef} className={shuffle.stack} {...handlers} pile={{ index: step, total }}
            ghost={ghost && { key: ghost.key, above: ghost.dir === "next" || reduced || ghost.dragged, ref: ghostRef, content: card(ghost.index) }}
            under={hasPeek ? { transform: pilePose("desktop", 1, step + 1), content: card(peekIndex) } : null}>
            {card(step, true)}
          </PaperStack>
          <button type="button" className={shuffle.arrow} onClick={() => commit("next")} aria-label={nextLabel}>
            <Icon name="next" />
          </button>
          <p className={shuffle.keys}>{t("onb.keys")}</p>
        </div>
      ) : (
        <>
          <div className={shuffle.deck} style={{ marginBottom: pileReserve(total) }}>
            <Pile index={step} total={total} layout="mobile" className={shuffle.sheet} />
            {hasPeek && (
              <div className={shuffle.ghost} aria-hidden="true" inert style={{ zIndex: 1, transform: pilePose("mobile", 1, step + 1) }}>
                {card(peekIndex)}
              </div>
            )}
            <div ref={cardRef} className={shuffle.top} {...handlers}>{card(step, true)}</div>
            {ghost && (
              <div key={ghost.key} ref={ghostRef} className={shuffle.ghost} aria-hidden="true" inert
                style={{ zIndex: ghost.dir === "next" || reduced || ghost.dragged ? 3 : 1 }}>
                {card(ghost.index)}
              </div>
            )}
          </div>
          <div className={shuffle.buttons}>
            <button type="button" className={shuffle.navBtn} onClick={() => commit("prev")} disabled={step === 0} aria-label={t("onb.prevTopic")}>
              <Icon name="prev" size={20} />
            </button>
            <p className={shuffle.hint}>{t("reader.hint")}</p>
            <button type="button" className={shuffle.navBtn} onClick={() => commit("next")} aria-label={nextLabel}>
              <Icon name="next" size={20} />
            </button>
          </div>
        </>
      )}
      <div className={styles.actions}>
        <ControlButton variant="primary" onClick={() => commit("next")}>{nextLabel} <Icon name="arrowRight" size={18} /></ControlButton>
        {rsButton}
      </div>
    </section>
  );

  const summary = (
    <ul className={styles.summary}>
      {TOPICS.map((tp) => {
        const p = prefs[tp.key];
        return (
          <li key={tp.key}>
            <span className={styles.sumName}>{tp[lang]}</span>
            <span className={p === "more" ? styles.pos : p === "less" ? styles.neg : styles.none}>
              {p === "more" ? `✓ ${t("prefs.more")}` : p === "less" ? `× ${t("prefs.less")}` : t("onb.notChosen")}
            </span>
          </li>
        );
      })}
    </ul>
  );
  const readyBody = (
    <>
      <h1 id="ready-title" ref={headingRef} tabIndex={-1} className={styles.title}>{t("onb.readyTitle")}</h1>
      <p className={styles.intro}>{t("onb.readyIntro", { total })}</p>
      {summary}
      <div className={styles.actions}>
        <ControlButton variant="primary" onClick={finish}>{t("onb.start")} <Icon name="arrowRight" size={18} /></ControlButton>
        <ControlButton variant="outline" onClick={() => setStep(0)}>{t("onb.review")}</ControlButton>
        {rsButton}
      </div>
      <p className={styles.small}>{t("onb.legend")}</p>
    </>
  );
  const readyStep = (
    <section aria-labelledby="ready-title" className={styles.body}>
      {desktop ? <PaperStack><div className={styles.ready}>{readyBody}</div></PaperStack> : <div className={`${styles.mCard} ${styles.ready}`}>{readyBody}</div>}
    </section>
  );

  return (
    <div className={`${styles.wrap} ${desktop ? styles.wide : ""}`}>
      {header}
      {done ? readyStep : topicStep}
      {rsOpen && (
        <ReadingDialog onClose={() => { setRsOpen(false); requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-haspopup=dialog]")?.focus()); }}>
          <ReadingSettings value={settingsApi.settings} onChange={settingsApi.update} compact />
        </ReadingDialog>
      )}
    </div>
  );
}

function ReadingDialog({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const { t } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab") return;
      const f = [...el.querySelectorAll<HTMLElement>("button, input")];
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className={styles.dialogRoot}>
      <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="rs-title" className={styles.dialog}>
        <div className={styles.dialogHead}>
          <h2 id="rs-title" className={styles.topic}>{t("onb.rsTitle")}</h2>
          <button type="button" className={styles.close} onClick={onClose}>× {t("onb.close")}</button>
        </div>
        <p className={styles.intro}>{t("onb.rsIntro")}</p>
        {children}
        <ControlButton variant="outline" onClick={onClose}>{t("onb.done")}</ControlButton>
      </div>
    </div>
  );
}
