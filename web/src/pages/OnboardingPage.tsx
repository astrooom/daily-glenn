import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ControlButton } from "../components/ControlButton/ControlButton";
import { Icon } from "../components/Icon/Icon";
import { Pile, pileReserve } from "../components/PaperStack/Pile";
import { ReadingSettings } from "../components/ReadingSettings/ReadingSettings";
import { useReducedMotion } from "../hooks/useMediaQuery";
import { useSwipe } from "../hooks/useSwipe";
import { KEYS, useStored } from "../lib/storage";
import { TOPICS } from "../lib/topics";
import { useApp } from "../state/AppContext";
import styles from "./onboarding.module.css";

// Lofi 2 onboarding 178:1984, restyled with tokens. Shown once; re-run from Settings.
export function OnboardingPage() {
  const { t, lang, prefsApi, settingsApi } = useApp();
  const { prefs, setPref } = prefsApi;
  const [, setOnboarded] = useStored<boolean>(KEYS.onboarded, false);
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const [rsOpen, setRsOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const total = TOPICS.length;
  const done = step >= total;
  const topic = TOPICS[Math.min(step, total - 1)];

  const finish = () => { setOnboarded(true); navigate("/"); };
  const next = () => setStep((s) => Math.min(total, s + 1));
  const prev = () => setStep((s) => Math.max(0, s - 1));
  const { handlers, commit } = useSwipe(cardRef, { onNext: next, onPrev: prev, canNext: true, canPrev: step > 0, reducedMotion: reduced });

  useEffect(() => { headingRef.current?.focus(); }, [done]);

  const progress = (
    <div className={styles.progress}>
      <p className={styles.progressText} aria-live="polite">
        {done ? t("onb.progressDone", { total }) : t("onb.progress", { n: step + 1, total })}
      </p>
      <div className={styles.bar} aria-hidden="true">
        {TOPICS.map((tp, i) => (
          <span key={tp.key} className={`${styles.seg} ${prefs[tp.key] ? styles.segDone : ""} ${i === step ? styles.segNow : ""}`} />
        ))}
      </div>
    </div>
  );

  const rsButtonEl = (
    <ControlButton variant="outline" onClick={() => setRsOpen(true)} aria-haspopup="dialog">
      <span aria-hidden="true">Aa</span> {t("onb.readingSettings")}
    </ControlButton>
  );

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <p className={styles.brand}>{t("app.wordmark")}</p>
        <button type="button" className={styles.skip} onClick={finish}>{t("onb.skip")}</button>
      </header>

      {!done ? (
        <section aria-labelledby="onb-title" className={styles.body}>
          <h1 id="onb-title" ref={headingRef} tabIndex={-1} className={styles.title}>{t("onb.title")}</h1>
          <p className={styles.intro}>{t("onb.intro")}</p>
          {progress}
          {/* Same paper pile as the reader: one sheet per topic still to come. */}
          <div className={styles.deck} style={{ marginBottom: pileReserve(total) }}>
          <Pile index={step} total={total} layout="mobile" className={styles.pileSheet} />
          <div ref={cardRef} className={styles.card} {...handlers}>
            <h2 className={styles.topic}>{topic[lang]}</h2>
            <p className={styles.desc}>{t(`topic.${topic.key}.desc`)}</p>
            <div className={styles.examples}>
              <p className={styles.exLabel}>{t("onb.examples")}</p>
              <p className={styles.ex1}>{t(`topic.${topic.key}.ex1`)}</p>
              <p className={styles.ex2}>{t(`topic.${topic.key}.ex2`)}</p>
            </div>
          </div>
          </div>
          <div className={styles.choices} role="radiogroup" aria-label={topic[lang]}>
            {(["more", "less"] as const).map((v) => {
              const on = prefs[topic.key] === v;
              return (
                <button
                  key={v} type="button" role="radio" aria-checked={on}
                  className={`${styles.choice} ${on ? styles.choiceOn : ""}`}
                  onClick={() => setPref(topic.key, v)}
                >
                  <span aria-hidden="true">{on ? (v === "more" ? "✓" : "×") : "○"}</span>
                  {t(v === "more" ? "onb.like" : "onb.notForMe")}
                </button>
              );
            })}
          </div>
          <p className={styles.hint}>{t("onb.hint")}</p>
          <ControlButton variant="primary" onClick={() => commit("next")}>
            {step === total - 1 ? t("onb.finish") : t("onb.next")} <Icon name="arrowRight" size={18} />
          </ControlButton>
          <p className={styles.small}>{t("onb.swipeHint")}</p>
          {step > 0 && <button type="button" className={styles.linkBtn} onClick={prev}>← {TOPICS[step - 1][lang]}</button>}
          {rsButtonEl}
        </section>
      ) : (
        <section aria-labelledby="ready-title" className={styles.body}>
          <h1 id="ready-title" ref={headingRef} tabIndex={-1} className={styles.title}>{t("onb.readyTitle")}</h1>
          <p className={styles.intro}>{t("onb.readyIntro", { total })}</p>
          {progress}
          <ul className={styles.summary}>
            {TOPICS.map((tp) => {
              const p = prefs[tp.key];
              return (
                <li key={tp.key}>
                  <span className={styles.sumName}>{tp[lang]}</span>
                  <span className={p === "more" ? styles.pos : p === "less" ? styles.neg : styles.none}>
                    {p === "more" ? t("onb.interested") : p === "less" ? t("onb.notInterested") : t("onb.notChosen")}
                  </span>
                </li>
              );
            })}
          </ul>
          <ControlButton variant="primary" onClick={finish}>{t("onb.start")} <Icon name="arrowRight" size={18} /></ControlButton>
          <ControlButton variant="outline" onClick={() => setStep(0)}>{t("onb.review")}</ControlButton>
          <p className={styles.small}>{t("onb.legend")}</p>
          {rsButtonEl}
        </section>
      )}
      <p className={styles.footer}>{t("onb.footer")}</p>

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
