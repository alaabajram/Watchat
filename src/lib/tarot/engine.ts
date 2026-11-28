// The Tarot reading engine (pure): spreads and positions, the deck (Fisher–Yates shuffle, orientation, cut),
// card selection, the patterns across a draw, and matching uploaded card pictures to cards by file name.
// The random source is passed in, so the server can use a secure generator and tests can use a fixed one.

import { CARD_IDS, cardOf, type Suit, type TarotCard } from "./cards";

// ---------------------------------------------------------------------------
// Spreads
// ---------------------------------------------------------------------------

export type Lang = "ar" | "en";
export type Position = {
  key: string;
  en: string;
  ar: string;
  /** What this position asks of the card (for the reader). */
  about: string;
  /** Place on the reading table: column / row (1-based) and rotation. */
  x: number;
  y: number;
  rotate?: number;
};
export type SpreadId = "daily" | "three" | "love" | "career" | "decision" | "celtic" | "custom";
export type SpreadDef = { id: SpreadId; en: string; ar: string; blurbEn: string; blurbAr: string; emoji: string; sizes: number[]; variants?: { key: string; en: string; ar: string }[] };

const P = (key: string, en: string, ar: string, about: string, x: number, y: number, rotate?: number): Position => ({ key, en, ar, about, x, y, ...(rotate ? { rotate } : {}) });
const row = (list: [string, string, string, string][]): Position[] => list.map(([k, en, ar, about], i) => P(k, en, ar, about, i + 1, 1));

export const SPREADS: SpreadDef[] = [
  { id: "daily", en: "Daily guidance", ar: "رسالة اليوم", emoji: "🌙", sizes: [1], blurbEn: "One card for today's energy and what to pay attention to.", blurbAr: "ورقة واحدة لطاقة يومك وما يستحق انتباهك." },
  {
    id: "three",
    en: "Three-card reading",
    ar: "قراءة الأوراق الثلاث",
    emoji: "🔮",
    sizes: [3],
    blurbEn: "Past, present and where things are heading — or another three-part view.",
    blurbAr: "الماضي والحاضر والاتجاه القادم — أو زاوية ثلاثية أخرى.",
    variants: [
      { key: "ppf", en: "Past · Present · Future", ar: "الماضي · الحاضر · المستقبل" },
      { key: "sca", en: "Situation · Challenge · Advice", ar: "الموقف · التحدي · النصيحة" },
      { key: "mbs", en: "Mind · Body · Spirit", ar: "العقل · الجسد · الروح" },
      { key: "kud", en: "What I know · What I don't see · What to do", ar: "ما أعرفه · ما لا أراه · ما عليّ فعله" },
    ],
  },
  { id: "love", en: "Love & relationships", ar: "الحب والعلاقات", emoji: "💞", sizes: [5], blurbEn: "Five cards on you, the other side, the bond between you, what's hidden and where it may go.", blurbAr: "خمس أوراق عنك، والطرف الآخر، والرابط بينكما، والخفي، والاتجاه." },
  { id: "career", en: "Career & money", ar: "العمل والمال", emoji: "💼", sizes: [5], blurbEn: "Five cards on your work and finances: where you stand, openings, obstacles and advice.", blurbAr: "خمس أوراق عن عملك ومالك: موقعك، الفرص، العوائق والنصيحة." },
  { id: "decision", en: "Decision", ar: "قرار", emoji: "⚖️", sizes: [5], blurbEn: "Two paths side by side, what you may be overlooking, and guidance.", blurbAr: "طريقان جنباً إلى جنب، وما قد يفوتك، والإرشاد." },
  { id: "celtic", en: "Celtic Cross", ar: "الصليب السلتي", emoji: "✝️", sizes: [10], blurbEn: "The classic ten-card reading for a full picture of a situation.", blurbAr: "القراءة الكلاسيكية بعشر أوراق لصورة كاملة عن الموقف." },
  { id: "custom", en: "Your own question", ar: "سؤالك الخاص", emoji: "✨", sizes: [1, 3, 5, 10], blurbEn: "Ask anything and choose 1, 3, 5 or 10 cards — the reader suggests the best fit.", blurbAr: "اسأل ما تشاء واختر 1 أو 3 أو 5 أو 10 أوراق — والقارئة تقترح الأنسب." },
];

export const spreadDef = (id: string): SpreadDef | null => SPREADS.find((s) => s.id === id) ?? null;
export const isSpreadId = (v: unknown): v is SpreadId => typeof v === "string" && SPREADS.some((s) => s.id === v);

const THREE: Record<string, [string, string, string, string][]> = {
  ppf: [
    ["past", "Past", "الماضي", "background and influences that shaped this"],
    ["present", "Present", "الحاضر", "the current situation"],
    ["future", "Future", "المستقبل", "the potential direction if things continue"],
  ],
  sca: [
    ["situation", "Situation", "الموقف", "where things stand"],
    ["challenge", "Challenge", "التحدي", "what stands in the way"],
    ["advice", "Advice", "النصيحة", "the most helpful approach"],
  ],
  mbs: [
    ["mind", "Mind", "العقل", "thoughts and mental state"],
    ["body", "Body", "الجسد", "physical and practical life"],
    ["spirit", "Spirit", "الروح", "the inner and spiritual dimension"],
  ],
  kud: [
    ["know", "What I know", "ما أعرفه", "what the person already sees clearly"],
    ["unseen", "What I don't see", "ما لا أراه", "the blind spot"],
    ["do", "What I should do", "ما عليّ فعله", "the action to take"],
  ],
};

const CELTIC: Position[] = [
  P("present", "Present situation", "الموقف الحالي", "the heart of the matter now", 2, 2),
  P("challenge", "Immediate challenge", "التحدي المباشر", "what crosses the situation", 2, 2, 90),
  P("foundation", "Foundation", "الأساس", "the underlying root of the situation", 2, 3),
  P("recent", "Recent past", "الماضي القريب", "what is passing away", 1, 2),
  P("goal", "Conscious goal", "الهدف الواعي", "what the person aims for or hopes", 2, 1),
  P("near", "Near future", "المستقبل القريب", "what is approaching", 3, 2),
  P("self", "Your attitude", "موقفك أنت", "the person's own stance", 4, 4),
  P("outside", "External influences", "التأثيرات الخارجية", "people and environment around them", 4, 3),
  P("hopes", "Hopes and fears", "الآمال والمخاوف", "what is hoped for and feared", 4, 2),
  P("outcome", "Potential outcome", "النتيجة المحتملة", "where this may lead if nothing changes", 4, 1),
];

const FIVE: Record<"love" | "career" | "decision" | "custom", [string, string, string, string][]> = {
  love: [
    ["you", "Your emotional state", "حالتك العاطفية", "the person's own feelings"],
    ["other", "The other side", "الطرف الآخر", "the other person's side, read symbolically — never as certain knowledge of their thoughts"],
    ["bond", "The dynamic between you", "الرابط بينكما", "what connects and moves between them"],
    ["hidden", "Challenge or hidden influence", "التحدي أو الخفي", "what complicates the relationship"],
    ["direction", "Direction and advice", "الاتجاه والنصيحة", "where it may go and how to approach it"],
  ],
  career: [
    ["now", "Current situation", "وضعك الحالي", "the professional or financial situation now"],
    ["chances", "Opportunities", "الفرص", "openings available"],
    ["obstacles", "Obstacles", "العوائق", "what stands in the way"],
    ["hidden", "Hidden influences", "تأثيرات خفية", "what is not obvious yet"],
    ["outcome", "Advice and outcome", "النصيحة والنتيجة", "the best approach and its likely result"],
  ],
  decision: [
    ["now", "Current situation", "الموقف الحالي", "where the person stands before choosing"],
    ["pathA", "Path A", "الطريق الأول", "what the first option may bring"],
    ["pathB", "Path B", "الطريق الثاني", "what the second option may bring"],
    ["overlooked", "What you may be overlooking", "ما قد يفوتك", "the factor not being considered"],
    ["guidance", "Guidance", "الإرشاد", "how to choose well"],
  ],
  custom: [
    ["situation", "Situation", "الموقف", "where things stand"],
    ["obstacle", "Obstacle", "العائق", "what stands in the way"],
    ["hidden", "Hidden influence", "الخفي", "what is not obvious"],
    ["advice", "Advice", "النصيحة", "the most helpful approach"],
    ["outcome", "Potential outcome", "النتيجة المحتملة", "where this may lead"],
  ],
};

/** The positions for a spread (and its variant / size). Always the exact number of cards the spread takes. */
export function positionsFor(spread: SpreadId, opts: { variant?: string; size?: number } = {}): Position[] {
  if (spread === "daily") return [P("today", "Today's guidance", "رسالة اليوم", "the energy of the day and what to notice", 1, 1)];
  if (spread === "three") return row(THREE[opts.variant && THREE[opts.variant] ? opts.variant : "ppf"]);
  if (spread === "celtic") return CELTIC;
  if (spread === "custom") {
    const n = [1, 3, 5, 10].includes(opts.size ?? 0) ? opts.size! : 3;
    if (n === 1) return [P("answer", "The heart of the matter", "جوهر الأمر", "the core answer to the question", 1, 1)];
    if (n === 3) return row(THREE.sca);
    if (n === 10) return CELTIC;
    return row(FIVE.custom);
  }
  return row(FIVE[spread]);
}

export const CLARIFY_POSITION = (n: number): Position => P(`clarify${n}`, `Clarification ${n}`, `توضيح ${n}`, "sheds light on the aspect the person asked about, read in relation to the original cards", 0, 0);

/** Suggest a spread for a question (simple local rules; the reader may refine it). */
export function suggestSpread(question: string): { spread: SpreadId; size: number } {
  const q = question.toLowerCase();
  if (/\b(or|should i|choose|decide|decision|between)\b|ولا|أو |اختار|أختار|قرار|اقرر|أقرر|بين /.test(q)) return { spread: "decision", size: 5 };
  if (/love|relationship|partner|ex\b|crush|marri|boyfriend|girlfriend|husband|wife|حب|علاقة|حبيب|زوج|خطيب|ارتباط|زواج/.test(q)) return { spread: "love", size: 5 };
  if (/job|work|career|boss|business|money|salary|invest|promotion|شغل|عمل|وظيفة|مدير|مال|فلوس|راتب|استثمار|ترقية|مشروع/.test(q)) return { spread: "career", size: 5 };
  if (q.trim().split(/\s+/).length > 30) return { spread: "celtic", size: 10 };
  return { spread: "three", size: 3 };
}

/** The reading category the reader uses for context. */
export type Category = "general" | "love" | "career" | "money" | "growth" | "decision" | "spiritual";
export const categoryFor = (spread: SpreadId, question: string): Category => {
  if (spread === "love") return "love";
  if (spread === "career") return /money|salary|debt|invest|مال|فلوس|راتب|دين|استثمار/.test(question.toLowerCase()) ? "money" : "career";
  if (spread === "decision") return "decision";
  const s = suggestSpread(question).spread;
  return s === "love" ? "love" : s === "career" ? "career" : s === "decision" ? "decision" : "general";
};

// ---------------------------------------------------------------------------
// Deck
// ---------------------------------------------------------------------------

/** One card in the deck: its id and whether it lies reversed. */
export type DeckCard = { c: string; r: boolean };
export type Rng = () => number;

/** A fresh 78-card deck: Fisher–Yates shuffle, each card independently reversed with probability `reversed`. */
export function newDeck(rng: Rng, reversed = 0.5): DeckCard[] {
  const ids = [...CARD_IDS];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const p = Math.min(Math.max(reversed, 0), 1);
  return ids.map((c) => ({ c, r: rng() < p }));
}

/** Cut the deck at a point: the bottom part goes on top (order otherwise kept). */
export function cutDeck(deck: DeckCard[], at: number): DeckCard[] {
  if (deck.length < 2) return deck;
  const k = Math.min(Math.max(Math.round(at), 1), deck.length - 1);
  return [...deck.slice(k), ...deck.slice(0, k)];
}

/** A drawn card, locked to a position. `slot` is where it lay in the face-down deck the viewer chose from. */
export type Pick = { pos: string; c: string; r: boolean; slot: number };

/**
 * The viewer picks the face-down card at `slot`. Refused if that card was already taken, the slot doesn't exist,
 * or every position is filled. The next free position (in spread order) gets it.
 */
export function pickCard(deck: DeckCard[], picks: Pick[], positions: Position[], slot: number): { ok: true; pick: Pick } | { ok: false; error: "taken" | "full" | "bad_slot" } {
  if (!Number.isInteger(slot) || slot < 0 || slot >= deck.length) return { ok: false, error: "bad_slot" };
  if (picks.some((p) => p.slot === slot)) return { ok: false, error: "taken" };
  const free = positions.find((p) => !picks.some((x) => x.pos === p.key));
  if (!free) return { ok: false, error: "full" };
  const d = deck[slot];
  return { ok: true, pick: { pos: free.key, c: d.c, r: d.r, slot } };
}

/** Slots still face down (not picked). */
export const remainingSlots = (deck: DeckCard[], picks: Pick[]) => deck.map((_, i) => i).filter((i) => !picks.some((p) => p.slot === i));

// ---------------------------------------------------------------------------
// Patterns across the draw (computed here, then given to the reader and shown in the reading)
// ---------------------------------------------------------------------------

export type Pattern = { key: string; en: string; ar: string };
const SUIT_LABEL: Record<Exclude<Suit, "major">, { en: string; ar: string; theme: string; themeAr: string }> = {
  cups: { en: "Cups", ar: "الكؤوس", theme: "emotions and relationships", themeAr: "المشاعر والعلاقات" },
  swords: { en: "Swords", ar: "السيوف", theme: "thoughts, decisions and conflict", themeAr: "الأفكار والقرارات والصراع" },
  wands: { en: "Wands", ar: "العصي", theme: "energy, ambition and action", themeAr: "الطاقة والطموح والفعل" },
  pentacles: { en: "Pentacles", ar: "العملات", theme: "money, work and material life", themeAr: "المال والعمل والحياة المادية" },
};
const RANK = ["", "Aces", "Twos", "Threes", "Fours", "Fives", "Sixes", "Sevens", "Eights", "Nines", "Tens"];
const RANK_AR = ["", "الآسات", "الاثنينات", "الثلاثات", "الأربعات", "الخمسات", "الستات", "السبعات", "الثمانيات", "التسعات", "العشرات"];

export function patternsOf(cards: { card: TarotCard; r: boolean }[]): Pattern[] {
  const out: Pattern[] = [];
  const n = cards.length;
  if (n < 3) return out;
  const majors = cards.filter((x) => x.card.suit === "major").length;
  if (majors / n >= 0.5) out.push({ key: "majors", en: `${majors} of ${n} cards are Major Arcana — this touches big life themes, not just day-to-day events`, ar: `${majors} من ${n} أوراق من الأركانا الكبرى — الموضوع يمسّ محطات كبيرة في الحياة لا مجرد أحداث يومية` });
  else if (majors === 0) out.push({ key: "no-majors", en: "No Major Arcana — the matter is in everyday hands and choices", ar: "لا توجد أوراق من الأركانا الكبرى — الأمر بين يديك وخياراتك اليومية" });
  for (const suit of ["cups", "swords", "wands", "pentacles"] as const) {
    const k = cards.filter((x) => x.card.suit === suit).length;
    if (k >= 2 && k / n >= 0.4) out.push({ key: `suit-${suit}`, en: `${k} ${SUIT_LABEL[suit].en}: ${SUIT_LABEL[suit].theme} dominate`, ar: `${k} من ${SUIT_LABEL[suit].ar}: ${SUIT_LABEL[suit].themeAr} في الصدارة` });
  }
  const missing = (["cups", "swords", "wands", "pentacles"] as const).filter((s) => !cards.some((x) => x.card.suit === s));
  if (n >= 5 && missing.length === 1) out.push({ key: `missing-${missing[0]}`, en: `No ${SUIT_LABEL[missing[0]].en} at all — ${SUIT_LABEL[missing[0]].theme} are absent from the picture`, ar: `لا توجد ${SUIT_LABEL[missing[0]].ar} — ${SUIT_LABEL[missing[0]].themeAr} غائبة عن الصورة` });
  for (let num = 1; num <= 10; num++) {
    const k = cards.filter((x) => x.card.suit !== "major" && x.card.number === num).length;
    if (k >= 2) out.push({ key: `num-${num}`, en: `${k} ${RANK[num]} — a repeated note of ${["", "new beginnings", "balance and choice", "growth", "stability", "conflict and change", "harmony", "reflection", "movement", "near completion", "endings"][num]}`, ar: `${k} من ${RANK_AR[num]} — تكرار يؤكد ${["", "البدايات الجديدة", "التوازن والاختيار", "النمو", "الاستقرار", "الصراع والتغيير", "الانسجام", "التأمل", "الحركة", "الاقتراب من الاكتمال", "النهايات"][num]}` });
  }
  const courts = cards.filter((x) => x.card.suit !== "major" && x.card.number > 10).length;
  if (courts >= 2) out.push({ key: "courts", en: `${courts} court cards — other people, or sides of yourself, play a strong part`, ar: `${courts} من أوراق البلاط — أشخاص آخرون، أو جوانب منك، لهم دور كبير` });
  const rev = cards.filter((x) => x.r).length;
  if (rev / n >= 0.6) out.push({ key: "reversed", en: `${rev} of ${n} reversed — energy turned inward, delayed or blocked rather than "bad"`, ar: `${rev} من ${n} مقلوبة — طاقة متجهة للداخل أو متأخرة أو محجوبة، لا "سيئة" بالضرورة` });
  return out;
}

// ---------------------------------------------------------------------------
// Card pictures: match an uploaded file name to a card
// ---------------------------------------------------------------------------

const MAJOR_NAMES: [number, string[]][] = [
  [0, ["fool", "الأحمق", "الاحمق"]],
  [1, ["magician", "magus", "الساحر"]],
  [2, ["high priestess", "priestess", "papess", "الكاهنة"]],
  [3, ["empress", "الإمبراطورة", "الامبراطورة"]],
  [4, ["emperor", "الإمبراطور", "الامبراطور"]],
  [5, ["hierophant", "pope", "الكاهن الأعظم", "الكاهن الاعظم"]],
  [6, ["lovers", "العشاق"]],
  [7, ["chariot", "العربة"]],
  [8, ["strength", "القوة"]],
  [9, ["hermit", "الناسك"]],
  [10, ["wheel of fortune", "wheel", "fortune", "عجلة الحظ"]],
  [11, ["justice", "العدالة"]],
  [12, ["hanged man", "hanged", "المعلق"]],
  [13, ["death", "الموت"]],
  [14, ["temperance", "الاعتدال"]],
  [15, ["devil", "الشيطان"]],
  [16, ["tower", "البرج"]],
  [17, ["star", "النجمة"]],
  [18, ["moon", "القمر"]],
  [19, ["sun", "الشمس"]],
  [20, ["judgement", "judgment", "الحكم"]],
  [21, ["world", "universe", "العالم"]],
];
const SUIT_WORDS: [Exclude<Suit, "major">, string[]][] = [
  ["cups", ["cups", "cup", "chalices", "chalice", "hearts", "الكؤوس", "كؤوس"]],
  ["swords", ["swords", "sword", "blades", "spades", "السيوف", "سيوف"]],
  ["wands", ["wands", "wand", "rods", "rod", "staves", "staff", "batons", "clubs", "العصي", "عصي"]],
  ["pentacles", ["pentacles", "pentacle", "coins", "coin", "disks", "discs", "diamonds", "العملات", "عملات"]],
];
const RANK_WORDS: [number, string[]][] = [
  [1, ["ace", "one", "01", "1", "آس"]],
  [2, ["two", "02", "2"]],
  [3, ["three", "03", "3"]],
  [4, ["four", "04", "4"]],
  [5, ["five", "05", "5"]],
  [6, ["six", "06", "6"]],
  [7, ["seven", "07", "7"]],
  [8, ["eight", "08", "8"]],
  [9, ["nine", "09", "9"]],
  [10, ["ten", "10"]],
  [11, ["page", "princess", "jack", "knave", "11", "تابع"]],
  [12, ["knight", "prince", "12", "فارس"]],
  [13, ["queen", "13", "ملكة"]],
  [14, ["king", "14", "ملك"]],
];
const ROMAN = ["0", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii", "xiii", "xiv", "xv", "xvi", "xvii", "xviii", "xix", "xx", "xxi"];

const minorId = (suit: Exclude<Suit, "major">, n: number) => `${suit}-${n === 1 ? "ace" : n <= 10 ? String(n).padStart(2, "0") : ["page", "knight", "queen", "king"][n - 11]}`;
const majorId = (n: number) => `major-${String(n).padStart(2, "0")}`;

/**
 * The card a picture is for, from its file name: "the_fool.jpg", "00-fool.png", "XIII Death", "ace_of_cups.webp",
 * "queen-of-swords", "Cups 07", "m13.jpg" / "c01.jpg" / "s14.jpg" / "w12.jpg" / "p05.jpg", Arabic names too.
 * Null when it can't tell.
 */
export function cardFromFileName(fileName: string): string | null {
  const base = fileName.replace(/\.[a-z0-9]{2,5}$/i, "").toLowerCase();
  // Short codes used by many public decks: m00–m21, c01–c14, s.., w.., p..
  const code = base.match(/^(?:.*[^a-z])?([mcswp])(\d{2})$/);
  if (code) {
    const n = Number(code[2]);
    if (code[1] === "m" && n <= 21) return majorId(n);
    const suit = ({ c: "cups", s: "swords", w: "wands", p: "pentacles" } as const)[code[1] as "c" | "s" | "w" | "p"];
    if (suit && n >= 1 && n <= 14) return minorId(suit, n);
  }
  const text = ` ${base.replace(/[_\-.,()[\]+]+/g, " ").replace(/\s+/g, " ").trim()} `;
  const words = text.trim().split(" ");
  const suit = SUIT_WORDS.find(([, ws]) => ws.some((w) => words.includes(w)))?.[0];
  if (suit) {
    const ranks = RANK_WORDS.filter(([, ws]) => ws.some((w) => words.includes(w))).map(([n]) => n);
    // Prefer a named rank (page, queen…) over a stray number (e.g. a "13" file prefix).
    const named = ranks.filter((n) => RANK_WORDS[n - 1][1].some((w) => /[a-z؀-ۿ]{3,}/.test(w) && words.includes(w)));
    const n = (named.length ? named : ranks)[0];
    return n ? minorId(suit, n) : null;
  }
  // Majors by name (longest names first so "high priestess" beats "priestess", "wheel of fortune" beats "fortune").
  const byName = MAJOR_NAMES.flatMap(([n, names]) => names.map((name) => ({ n, name }))).sort((a, b) => b.name.length - a.name.length);
  for (const { n, name } of byName) if (text.includes(` ${name} `)) return majorId(n);
  // Majors by number: "13", "major 13", "XIII", "arcana 05".
  const roman = words.find((w) => ROMAN.indexOf(w) > 0);
  if (roman) return majorId(ROMAN.indexOf(roman));
  const num = words.find((w) => /^\d{1,2}$/.test(w) && Number(w) <= 21);
  return num !== undefined ? majorId(Number(num)) : null;
}

/** Display name of a card in a language. */
export const cardName = (id: string, lang: Lang) => {
  const c = cardOf(id);
  return c ? (lang === "ar" ? c.nameAr : c.nameEn) : id;
};
