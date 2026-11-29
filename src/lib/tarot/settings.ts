// Tarot reader settings (pure): reader persona, prices, limits and the reversed-card chance. Kept in
// tarot_settings.settings and cleaned here so a bad value can never break a reading.

import { cleanPath } from "../play/home";

export type TarotSettings = {
  readerNameAr: string;
  readerNameEn: string;
  greetingAr: string;
  greetingEn: string;
  /** Extra guidance for the reader's voice (house style). */
  styleNote: string;
  /** Chance each card lies reversed, 0–100. */
  reversedPct: number;
  /** Ping per reading by number of cards. The daily card is free once a day. */
  price1: number;
  price3: number;
  price5: number;
  price10: number;
  /** Follow-up questions and clarification cards included in a reading. */
  followups: number;
  clarifiers: number;
  model: string;
  enabled: boolean;
  /** The reader's title under her name (e.g. "Grand Oracle"). */
  readerTitleAr: string;
  readerTitleEn: string;
  /** The reading room's hero on the Today page: an animated GIF / WebP or a short MP4 / WebM loop. */
  heroPath: string | null;
  /** Full-screen background of the reading (cards + the reader's chat bubbles): GIF / WebP or MP4 / WebM loop. */
  readingBgPath: string | null;
  heroKickerAr: string;
  heroKickerEn: string;
  heroTitleAr: string;
  heroTitleEn: string;
  heroTextAr: string;
  heroTextEn: string;
  heroCtaAr: string;
  heroCtaEn: string;
  /** Shown on the reader's card ("Deck: …"). */
  deckNameAr: string;
  deckNameEn: string;
  /** Optional picture per spread for the reading room's spread cards (stored paths); emoji tiles otherwise. */
  spreadArt: Partial<Record<string, string>>;
  /** Music for the pre-reading ritual: one track plays each day, in a shuffled order (`trackOfDay`). */
  ritualTracks: { path: string; name: string }[];
};

export const READER_MODELS = ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-5-5"] as const;

export const DEFAULT_TAROT: TarotSettings = {
  readerNameAr: "نور",
  readerNameEn: "Noor",
  greetingAr: "أهلاً بك في غرفة القراءة. خذ نفساً هادئاً… ما الذي يشغل بالك اليوم؟",
  greetingEn: "Welcome to the reading room. Take a slow breath… what is on your mind today?",
  styleNote: "",
  reversedPct: 50,
  price1: 10,
  price3: 20,
  price5: 30,
  price10: 45,
  followups: 8,
  clarifiers: 2,
  model: "claude-sonnet-5-5",
  enabled: true,
  readerTitleAr: "العرّافة الكبرى",
  readerTitleEn: "Grand Oracle",
  heroPath: null,
  readingBgPath: null,
  heroKickerAr: "غرفة القراءة // مفتوحة الآن",
  heroKickerEn: "Mystic sanctuary // live",
  heroTitleAr: "غرفة قراءة التاروت",
  heroTitleEn: "The Tarot reading room",
  heroTextAr: "اسحب أوراقك بنفسك من مجموعة كاملة من ٧٨ ورقة، واجلس مع القارئة لقراءة خاصة بك. ورقة اليوم مجانية.",
  heroTextEn: "Draw your own cards from a full 78-card deck and sit with the reader for a reading of your own. Today's card is free.",
  heroCtaAr: "ادخل غرفة القراءة",
  heroCtaEn: "Enter the sanctuary",
  deckNameAr: "الأركانا السماوية",
  deckNameEn: "Celestial Arcana",
  spreadArt: {},
  ritualTracks: [],
};

export const SPREAD_KEYS = ["daily", "three", "love", "career", "decision", "celtic", "custom"] as const;

const txt = (v: unknown, n: number, d: string) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : d);
const int = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(Math.max(n, lo), hi) : d;
};

export function cleanTarotSettings(raw: unknown, fallbackPrice3?: number): TarotSettings {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = { ...DEFAULT_TAROT, ...(fallbackPrice3 != null ? { price3: fallbackPrice3 } : {}) };
  return {
    readerNameAr: txt(o.readerNameAr, 40, d.readerNameAr),
    readerNameEn: txt(o.readerNameEn, 40, d.readerNameEn),
    greetingAr: txt(o.greetingAr, 300, d.greetingAr),
    greetingEn: txt(o.greetingEn, 300, d.greetingEn),
    styleNote: typeof o.styleNote === "string" ? o.styleNote.trim().slice(0, 400) : "",
    reversedPct: int(o.reversedPct, 0, 100, d.reversedPct),
    price1: int(o.price1, 0, 10000, d.price1),
    price3: int(o.price3, 0, 10000, d.price3),
    price5: int(o.price5, 0, 10000, d.price5),
    price10: int(o.price10, 0, 10000, d.price10),
    followups: int(o.followups, 0, 30, d.followups),
    clarifiers: int(o.clarifiers, 0, 5, d.clarifiers),
    model: (READER_MODELS as readonly string[]).includes(o.model as string) ? (o.model as string) : d.model,
    enabled: o.enabled !== false,
    readerTitleAr: txt(o.readerTitleAr, 40, d.readerTitleAr),
    readerTitleEn: txt(o.readerTitleEn, 40, d.readerTitleEn),
    heroPath: cleanPath(o.heroPath),
    readingBgPath: cleanPath(o.readingBgPath),
    heroKickerAr: txt(o.heroKickerAr, 50, d.heroKickerAr),
    heroKickerEn: txt(o.heroKickerEn, 50, d.heroKickerEn),
    heroTitleAr: txt(o.heroTitleAr, 60, d.heroTitleAr),
    heroTitleEn: txt(o.heroTitleEn, 60, d.heroTitleEn),
    heroTextAr: txt(o.heroTextAr, 240, d.heroTextAr),
    heroTextEn: txt(o.heroTextEn, 240, d.heroTextEn),
    heroCtaAr: txt(o.heroCtaAr, 30, d.heroCtaAr),
    heroCtaEn: txt(o.heroCtaEn, 30, d.heroCtaEn),
    deckNameAr: txt(o.deckNameAr, 40, d.deckNameAr),
    deckNameEn: txt(o.deckNameEn, 40, d.deckNameEn),
    ritualTracks: (Array.isArray(o.ritualTracks) ? o.ritualTracks : [])
      .map((t) => {
        const x = (t && typeof t === "object" ? t : {}) as Record<string, unknown>;
        const path = cleanPath(x.path);
        return path && /\.(mp3|m4a|wav)$/i.test(path) ? { path, name: txt(x.name, 80, "") } : null;
      })
      .filter((t): t is { path: string; name: string } => Boolean(t))
      .slice(0, MAX_RITUAL_TRACKS),
    spreadArt: Object.fromEntries(
      SPREAD_KEYS.map((k) => [k, cleanPath(((o.spreadArt && typeof o.spreadArt === "object" ? o.spreadArt : {}) as Record<string, unknown>)[k])]).filter((x): x is [string, string] => Boolean(x[1])),
    ),
  };
}

/** What a reading costs: the daily card is free once per day (`dailyUsed` = already drawn today). */
export function priceFor(s: TarotSettings, spread: string, size: number, dailyUsed: boolean): number {
  if (spread === "daily") return dailyUsed ? s.price1 : 0;
  return size >= 10 ? s.price10 : size >= 5 ? s.price5 : size >= 3 ? s.price3 : s.price1;
}

export const MAX_RITUAL_TRACKS = 30;

/** Days since 1970-01-01 for a "YYYY-MM-DD" day (Gulf day strings). */
export function dayNumber(day: string): number {
  return Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
}

/** Small seeded generator (mulberry32) so every viewer gets the same order. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cycleOrder(count: number, cycle: number): number[] {
  const rng = seeded(cycle * 7919 + count);
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * Which ritual track plays on a given day: every track once per round, in a new shuffled order each round, and
 * never the same track two days running (also across rounds). Null when there are no tracks.
 */
export function trackOfDay(count: number, day: number): number | null {
  if (count <= 0) return null;
  if (count === 1) return 0;
  if (count === 2) return ((day % 2) + 2) % 2;
  const cycle = Math.floor(day / count);
  const order = cycleOrder(count, cycle);
  // The first day of a round must not repeat the last day of the round before.
  const prevLast = cycleOrder(count, cycle - 1)[count - 1];
  if (order[0] === prevLast) [order[0], order[1]] = [order[1], order[0]];
  return order[((day % count) + count) % count];
}
