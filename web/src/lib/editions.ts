import { addDays, editionTimePassed, stockholmDate } from "./dates";
import type { Edition, EditionIndexItem } from "./types";

const BASE = import.meta.env.BASE_URL;

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function loadIndex(): Promise<EditionIndexItem[]> {
  const idx = await getJson<{ editions: EditionIndexItem[] }>("editions/index.json");
  return [...idx.editions].sort((a, b) => b.date.localeCompare(a.date));
}

const cache = new Map<string, Promise<Edition>>();
export function loadEdition(item: EditionIndexItem): Promise<Edition> {
  const file = item.file ?? `${item.date}.json`;
  if (!cache.has(file)) {
    cache.set(
      file,
      getJson<Edition>(`editions/${file}`).then((e) =>
        // The checked-in sample edition stands in for "today" during development.
        e.sample ? { ...e, edition_date: item.date } : e,
      ),
    );
  }
  return cache.get(file)!;
}

/** Dev index entries for the sample are dated "today" so the edition selector works. */
export function normaliseIndex(items: EditionIndexItem[], now = new Date()): EditionIndexItem[] {
  const today = stockholmDate(now);
  return items.map((i) => (i.date === "sample" ? { ...i, date: today, published_at: `${today}T06:00:00Z` } : i));
}

/** Is an edition visible yet? Today's needs 07:00 Stockholm; earlier days always are. */
export function isPublished(item: EditionIndexItem, now = new Date()): boolean {
  const today = stockholmDate(now);
  if (item.date < today) return true;
  if (item.date > today) return false;
  return editionTimePassed(now);
}

/** SPEC 3.3: today's once ≥ 07:00 and present, else the newest available (labelled by date). */
export function defaultEdition(items: EditionIndexItem[], now = new Date()): EditionIndexItem | undefined {
  return items.find((i) => isPublished(i, now)) ?? items[items.length - 1];
}

/** The three chips: two previous days + today (SPEC 1). */
export function selectorDays(now = new Date()): string[] {
  const today = stockholmDate(now);
  return [addDays(today, -2), addDays(today, -1), today];
}
