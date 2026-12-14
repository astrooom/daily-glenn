import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import en from "../i18n/en.json";
import sv from "../i18n/sv.json";
import { defaultEdition, loadEdition, loadIndex, normaliseIndex } from "../lib/editions";
import { rankStories, type RankedStory } from "../lib/ranking";
import { RANKING } from "../lib/ranking.config";
import type { Edition, EditionIndexItem, Lang } from "../lib/types";
import { useApplySettings, usePrefs, useSettings } from "./settings";

const MESSAGES: Record<Lang, Record<string, string>> = { en, sv };
export type T = (key: string, vars?: Record<string, string | number>) => string;

export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const msg = MESSAGES[lang][key] ?? MESSAGES.en[key] ?? key;
  return vars ? msg.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) : msg;
}

type Status = "loading" | "ready" | "error" | "empty";

interface AppValue {
  t: T;
  lang: Lang;
  settingsApi: ReturnType<typeof useSettings>;
  prefsApi: ReturnType<typeof usePrefs>;
  index: EditionIndexItem[];
  status: Status;
  edition?: Edition;
  stories: RankedStory[];
  activeDate?: string;
  defaultDate?: string;
  selectDate: (date: string | undefined) => void;
}

const Ctx = createContext<AppValue | null>(null);

export function AppProvider({ children, date }: { children: ReactNode; date?: string }) {
  const settingsApi = useSettings();
  const prefsApi = usePrefs();
  const { settings } = settingsApi;
  useApplySettings(settings);

  const [index, setIndex] = useState<EditionIndexItem[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [edition, setEdition] = useState<Edition>();
  const [chosen, setChosen] = useState<string | undefined>(date);

  useEffect(() => setChosen(date), [date]);

  useEffect(() => {
    loadIndex()
      .then((items) => {
        const norm = normaliseIndex(items);
        setIndex(norm);
        if (!norm.length) setStatus("empty");
      })
      .catch(() => setStatus("error"));
  }, []);

  const defaultDate = useMemo(() => defaultEdition(index)?.date, [index]);
  const activeDate = chosen && index.some((i) => i.date === chosen) ? chosen : defaultDate;

  useEffect(() => {
    const item = index.find((i) => i.date === activeDate);
    if (!item) return;
    let live = true;
    setStatus("loading");
    loadEdition(item)
      .then((e) => live && (setEdition(e), setStatus("ready")))
      .catch(() => live && setStatus("error"));
    return () => { live = false; };
  }, [index, activeDate]);

  const interestedKey = [...prefsApi.interested].sort().join(",");
  const stories = useMemo(
    () => (edition
      ? rankStories(edition.stories, prefsApi.interested,
        { ...RANKING, NATIONAL_MIN_SCORE: settings.minScore, LOCAL_MIN_SCORE: settings.minScore })
      : []),
    // re-rank immediately when preferences or the threshold change (SPEC 6.5)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [edition, interestedKey, settings.minScore],
  );

  const lang = settings.lang;
  const value: AppValue = {
    t: (k, v) => translate(lang, k, v),
    lang, settingsApi, prefsApi, index, status, edition, stories, activeDate, defaultDate,
    selectDate: setChosen,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}
