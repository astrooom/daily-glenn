import { useEffect } from "react";
import { KEYS, useStored } from "../lib/storage";
import type { Lang, TopicKey } from "../lib/types";

export type TextSize = "standard" | "large" | "xlarge";
export interface Settings {
  lang: Lang;
  textSize: TextSize;
  lineSpacing: "comfortable" | "spacious";
  font: "standard" | "lexend";
  colorBlind: boolean;
  // Desktop-only design items: stored locally, nothing is sent (SPEC 7.6)
  summary: "daily" | "weekly";
  notify: "daily" | "none";
  email: boolean;
  sms: boolean;
  push: boolean;
}

export function browserLang(): Lang {
  const l = (typeof navigator !== "undefined" ? navigator.languages?.[0] ?? navigator.language : "sv") || "sv";
  return l.toLowerCase().startsWith("en") ? "en" : "sv";
}

export const defaultSettings = (): Settings => ({
  lang: browserLang(), textSize: "standard", lineSpacing: "comfortable", font: "standard", colorBlind: false,
  summary: "daily", notify: "daily", email: true, sms: false, push: true,
});

const DEFAULTS = defaultSettings();

export function useSettings() {
  const [stored, setStored] = useStored<Partial<Settings>>(KEYS.settings, {});
  const settings: Settings = { ...DEFAULTS, ...stored };
  const update = (patch: Partial<Settings>) => setStored((prev) => ({ ...prev, ...patch }));
  const reset = () => setStored({});
  return { settings, update, reset };
}

/** Reflect reading settings on <html> so tokens.css can respond. */
export function useApplySettings(s: Settings) {
  useEffect(() => {
    const root = document.documentElement;
    root.lang = s.lang;
    root.dataset.textSize = s.textSize;
    root.dataset.lineSpacing = s.lineSpacing;
    root.dataset.font = s.font;
    root.dataset.colorblind = s.colorBlind ? "on" : "off";
  }, [s.lang, s.textSize, s.lineSpacing, s.font, s.colorBlind]);
}

export type Pref = "more" | "less";
export type Prefs = Partial<Record<TopicKey, Pref>>;

export function usePrefs() {
  const [prefs, setPrefs] = useStored<Prefs>(KEYS.prefs, {});
  const setPref = (topic: TopicKey, p: Pref) => setPrefs((prev) => ({ ...prev, [topic]: p }));
  const interested = new Set(Object.entries(prefs).filter(([, v]) => v === "more").map(([k]) => k as TopicKey));
  return { prefs, setPrefs, setPref, interested };
}
