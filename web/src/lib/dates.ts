import generated from "../generated/config.json";
import type { Lang } from "./types";

export const TZ = generated.edition.timezone; // Europe/Stockholm
const [EH, EM] = generated.edition.time.split(":").map(Number);

/** Y-M-D of an instant in Stockholm. */
export function stockholmDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

function stockholmHM(d: Date): [number, number] {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  return [Number(p.find((x) => x.type === "hour")!.value), Number(p.find((x) => x.type === "minute")!.value)];
}

/** True once today's 07:00 Stockholm has passed. */
export function editionTimePassed(now: Date = new Date()): boolean {
  const [h, m] = stockholmHM(now);
  return h > EH || (h === EH && m >= EM);
}

export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

const locale = (lang: Lang) => (lang === "sv" ? "sv-SE" : "en-GB");
const asDate = (ymd: string) => new Date(`${ymd}T12:00:00Z`);

/** "7 DEC" chip label. */
export function chipLabel(ymd: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short", timeZone: "UTC" })
    .format(asDate(ymd)).replace(".", "").toUpperCase();
}

/** "23 Nov" / "23 nov." */
export function shortDate(ymd: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short", timeZone: "UTC" }).format(asDate(ymd));
}

/** "11 Dec 2026" / "11 dec. 2026" for headers. */
export function longDate(ymd: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(asDate(ymd));
}

/** "10 Dec at 08:45" for an ISO instant, in Stockholm time. */
export function dateTime(iso: string, lang: Lang): { date: string; time: string } {
  const d = new Date(iso);
  return {
    date: new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short", timeZone: TZ }).format(d),
    time: new Intl.DateTimeFormat(locale(lang), { hour: "2-digit", minute: "2-digit", timeZone: TZ, hourCycle: "h23" }).format(d),
  };
}

export const EDITION_TIME = generated.edition.time;
