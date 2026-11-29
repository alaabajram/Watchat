// The reading told as chat bubbles: the interpretation is cut into short beats, one bubble per tap.
// Pure (types only) so it runs in the browser and in tests.

import type { TarotView } from "./store";

type Lang = "ar" | "en";

export type Beat = {
  key: string;
  /** Which card is in the spotlight while this bubble is on screen (index into view.positions). */
  card: number | null;
  kind: "note" | "opening" | "patterns" | "card" | "text" | "label" | "takeaway" | "closing";
  /** Small heading inside the bubble (card name, "The bigger picture", …). */
  title?: string;
  sub?: string;
  text: string;
};

const LABELS = {
  ar: { fallback: "القارئة غير متاحة الآن، فهذه قراءة من المعاني التقليدية للأوراق.", reversed: "مقلوبة", upright: "معتدلة", symbolism: "الرمزية", adds: "ما تضيفه", big: "الصورة الكاملة", tensions: "التوترات", strongest: "الأوراق الأقوى", overlooked: "ما قد يفوتك", guidance: "الإرشاد", takeaway: "الخلاصة", watch: "انتبه إلى", direction: "الاتجاه المحتمل", patterns: "أنماط في السحب" },
  en: { fallback: "The reader is unavailable right now, so this reading uses the cards' traditional meanings.", reversed: "Reversed", upright: "Upright", symbolism: "Symbolism", adds: "What it adds", big: "The bigger picture", tensions: "Tensions", strongest: "The strongest cards", overlooked: "What you may be overlooking", guidance: "Guidance", takeaway: "The takeaway", watch: "Pay attention to", direction: "A possible direction", patterns: "Patterns in the draw" },
};

/** Longest bubble before it is split at a sentence end. */
export const BUBBLE_MAX = 280;

/** Split text into bubble-sized pieces: by paragraph, then long paragraphs at sentence ends. */
export function chunks(text: string, max = BUBBLE_MAX): string[] {
  const out: string[] = [];
  for (const para of text.split(/\n+/).map((p) => p.trim()).filter(Boolean)) {
    if (para.length <= max) {
      out.push(para);
      continue;
    }
    const sentences = para.match(/[^.!?؟。…]+[.!?؟。…]*["'”»)]*\s*/g) ?? [para];
    let cur = "";
    for (const s of sentences) {
      if (cur && (cur + s).trim().length > max) {
        out.push(cur.trim());
        cur = "";
      }
      cur += s;
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}

/** Every bubble of a revealed reading, in order. Empty until the interpretation has arrived. */
export function readingBeats(view: Pick<TarotView, "reading" | "positions" | "picks" | "patterns">, lang: Lang): Beat[] {
  const r = view.reading;
  if (!r) return [];
  const t = LABELS[lang];
  const L = (o: { ar: string; en: string }) => (lang === "ar" ? o.ar : o.en);
  const beats: Beat[] = [];
  const push = (b: Omit<Beat, "key">, many = false) => {
    if (many) chunks(b.text).forEach((text, i) => beats.push({ ...b, text, title: i === 0 ? b.title : undefined, key: `${beats.length}` }));
    else if (b.text.trim()) beats.push({ ...b, key: `${beats.length}` });
  };

  if (r.fallback) push({ kind: "note", card: null, text: t.fallback });
  if (r.opening) push({ kind: "opening", card: null, text: r.opening }, true);
  if (view.patterns.length) push({ kind: "patterns", card: null, title: t.patterns, text: view.patterns.map(L).join(" · ") });

  view.positions.forEach((pos, i) => {
    const pick = view.picks.find((p) => p.pos === pos.key);
    const card = pick?.card;
    if (!pick || !card) return;
    const c = r.cards.find((x) => x.n === i + 1);
    const keys = (pick.r ? card.keywordsRev : card.keywordsUp).join(" · ");
    push({ kind: "card", card: i, title: `${L({ ar: card.nameAr, en: card.nameEn })} · ${pick.r ? t.reversed : t.upright}`, sub: `${i + 1} · ${L(pos)}`, text: keys || L(pos) });
    if (c?.symbolism) push({ kind: "text", card: i, title: t.symbolism, text: c.symbolism }, true);
    if (c?.meaning) push({ kind: "text", card: i, text: c.meaning }, true);
    if (c?.contribution) push({ kind: "text", card: i, title: `✦ ${t.adds}`, text: c.contribution }, true);
  });

  if (r.bigPicture) push({ kind: "label", card: null, title: t.big, text: r.bigPicture }, true);
  if (r.tensions) push({ kind: "text", card: null, title: t.tensions, text: r.tensions }, true);
  if (r.strongest) push({ kind: "text", card: null, title: t.strongest, text: r.strongest }, true);
  if (r.overlooked) push({ kind: "text", card: null, title: t.overlooked, text: r.overlooked }, true);
  if (r.takeaway) push({ kind: "takeaway", card: null, title: t.takeaway, text: r.takeaway });
  if (r.guidance) push({ kind: "text", card: null, title: t.guidance, text: r.guidance }, true);
  if (r.watch) push({ kind: "text", card: null, title: t.watch, text: r.watch }, true);
  if (r.direction) push({ kind: "text", card: null, title: t.direction, text: r.direction }, true);
  if (r.closingQuestion) push({ kind: "closing", card: null, text: `“${r.closingQuestion}”` });
  return beats;
}
