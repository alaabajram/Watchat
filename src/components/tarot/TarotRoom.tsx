"use client";

// The reading room: welcome → consultation → deck (shuffle, cut, pick face down) → 3D reveal on the reading table →
// the reader's interpretation → follow-up conversation and clarification cards. Every card the viewer sees was
// picked by them and locked on the server first; this component never knows a card before it is picked.

/* eslint-disable @next/next/no-img-element */
import { CutIcon, ShuffleIcon } from "./DeckIcons";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SPREADS, type Position, type SpreadId } from "@/lib/tarot/engine";
import type { ChatMsg, PublicCard, TarotView, ViewPick } from "@/lib/tarot/store";
import { postJson } from "../play/post";
import { readingBeats } from "@/lib/tarot/beats";
import { Ritual, startRitualMusic } from "./Ritual";
import { ambient, cue, isMuted, setMuted, unlockSound } from "./sound";

export type RoomConfig = {
  readerName: string;
  greeting: string;
  readerImage: string | null;
  back: string | null;
  prices: { daily: number; p1: number; p3: number; p5: number; p10: number };
  dailyDone: string | null;
  readerTitle: string;
  deckName: string;
  /** Today's word from the card of the day (null until drawn). */
  todayWord: string | null;
  streak: number;
  spreadArt: Record<string, string>;
  chamber: { media: string | null; isVideo: boolean };
  /** Full-screen background of the reading stage. */
  readingBg?: { media: string | null; isVideo: boolean };
  /** Today's ritual music (one track a day, shuffled) and its name. */
  ritual?: { track: string | null; name: string | null };
};

/** How each reading type is presented in the room: ribbon, call to action, depth line and colour. */
const SPREAD_LOOK: Record<SpreadId, { tagAr: string; tagEn: string; ctaAr: string; ctaEn: string; metaAr: string; metaEn: string; tone: "gold" | "green" | "coral" | "violet" | "blue" }> = {
  daily: { tagAr: "مجانية اليوم", tagEn: "Free", ctaAr: "سحب الورقة", ctaEn: "Draw", metaAr: "سحب فوري", metaEn: "Instant draw", tone: "gold" },
  three: { tagAr: "الأكثر طلباً", tagEn: "Popular", ctaAr: "بدء القراءة", ctaEn: "Begin", metaAr: "عمق متوسط", metaEn: "Medium depth", tone: "green" },
  love: { tagAr: "تناغم عميق", tagEn: "Synergy", ctaAr: "كشف الرابطة", ctaEn: "Reveal the bond", metaAr: "كشف الروابط", metaEn: "Bonds revealed", tone: "coral" },
  career: { tagAr: "تخطيط", tagEn: "Strategy", ctaAr: "استشارة المسار", ctaEn: "Consult the path", metaAr: "تخطيط وتوجيه", metaEn: "Planning & guidance", tone: "gold" },
  decision: { tagAr: "وضوح", tagEn: "Clarity", ctaAr: "فتح البصيرة", ctaEn: "Open insight", metaAr: "أعلى وضوح", metaEn: "Highest clarity", tone: "violet" },
  celtic: { tagAr: "قراءة شاملة", tagEn: "Master", ctaAr: "القراءة الكاملة", ctaEn: "Full reading", metaAr: "الصورة الكاملة", metaEn: "The whole picture", tone: "violet" },
  custom: { tagAr: "على مقاسك", tagEn: "Open", ctaAr: "اسأل سؤالك", ctaEn: "Ask yours", metaAr: "القارئة تقترح الأنسب", metaEn: "The reader suggests", tone: "blue" },
};

type Lang = "ar" | "en";

const T = {
  ar: {
    room: "غرفة القراءة",
    begin: "ابدأ قراءة",
    choose: "اختر نوع القراءة",
    free: "مجانية اليوم",
    seenToday: "قراءة اليوم",
    ping: (n: number) => `${n} بينج`,
    history: "قراءاتي",
    yourQuestion: "ما سؤالك؟",
    questionHint: "اكتب ما يشغل بالك بكلماتك… كلما كان أوضح كانت القراءة أدق.",
    optional: "(اختياري)",
    next: "متابعة",
    listening: "نور تستمع…",
    clarifyHint: "أجب إن أردت، أو تابع مباشرة.",
    suggested: "القراءة المقترحة",
    cards: (n: number) => (n === 1 ? "ورقة واحدة" : `${n} أوراق`),
    startFor: (n: number) => (n > 0 ? `ابدأ القراءة — ${n} بينج` : "ابدأ القراءة"),
    needPing: (n: number) => `تحتاج ${n} بينج لهذه القراءة.`,
    getPing: "احصل على بينج",
    focus: "ركّز على سؤالك… ثم اخلط الأوراق، اقطعها إن شئت، واختر بنفسك.",
    shuffle: "اخلط",
    cut: "اقطع",
    cutPick: "اختر مكان القطع",
    pickN: (left: number) => (left === 1 ? "اختر ورقة أخيرة" : `اختر ${left} أوراق`),
    locked: "الأوراق المختارة مثبتة ولا تتغير.",
    reveal: "اكشف الورقة التالية",
    revealOne: "اكشف ورقتك",
    revealAll: "اكشف كل الأوراق",
    studying: "القارئة تتأمل أوراقك…",
    reversed: "مقلوبة",
    upright: "معتدلة",
    position: "الموضع",
    symbolism: "الرمزية",
    meaning: "المعنى في قراءتك",
    contributes: "ما تضيفه",
    bigPicture: "الصورة الكاملة",
    tensions: "التوترات",
    strongest: "الأوراق الأقوى",
    overlooked: "ما قد يفوتك",
    guidance: "الإرشاد والاتجاه",
    takeaway: "الخلاصة",
    watch: "انتبه إلى",
    direction: "الاتجاه المحتمل",
    patterns: "أنماط في السحب",
    ask: "اسأل القارئة",
    askHint: "مثلاً: لماذا ظهرت هذه الورقة؟ ماذا لو اخترت الطريق الآخر؟",
    send: "أرسل",
    left: (n: number) => `${n} أسئلة متبقية`,
    noMore: "انتهت أسئلة هذه القراءة. يمكنك بدء قراءة جديدة متى شئت.",
    clarify: "اسحب ورقة توضيح",
    clarifyAsk: "ما الجانب الذي تريد توضيحه؟",
    clarifyWhy: "ورقة توضيح واحدة تُسحب من الأوراق المتبقية لتلقي ضوءاً على جانب معيّن — الأوراق الأصلية تبقى كما هي.",
    clarifyPick: "اختر ورقة من الأوراق المتبقية",
    clarifyLeft: (n: number) => `${n} متبقية`,
    title: "اسم القراءة",
    save: "حفظ",
    saved: "محفوظة في قراءاتي ✓",
    newReading: "قراءة جديدة",
    mute: "كتم الصوت",
    unmute: "تشغيل الصوت",
    disclaimer: "التاروت هنا للتأمل والترفيه، وليس تنبؤاً مؤكداً ولا بديلاً عن نصيحة مختص.",
    fallback: "القارئة غير متاحة الآن، فهذه قراءة من المعاني التقليدية للأوراق.",
    error: "حدث خطأ. حاول مرة أخرى.",
    back: "رجوع",
    readingFor: "سؤالك",
    general: "قراءة عامة",
    offer: "اسحب ورقة توضيح",
    exit: "خروج",
    layoutLabel: "نمط الفرش الفلكي:",
    askStars: "ما سؤالك للنجوم؟",
    arena1: "ميدان الورقة الواحدة",
    arena3: "ميدان التموضع الثلاثي",
    arena5: "ميدان الأوراق الخمس",
    arena10: "ميدان الصليب السلتي",
    lockedN: "أوراق مثبتة",
    allChosen: "اكتملت أوراقك",
    revealCta: "ابدأ الكشف وقراءة الطالع",
    pickMore: (n: number) => (n === 1 ? "اختر ورقة أخيرة" : `اختر ${n} أوراق`),
    freeWord: "مجاناً",
    serverLocked: "الأوراق مثبتة على الخادم ولا تتغير",
    subtitle: "MYSTIC SANCTUARY // CH.04",
    energy: "طاقة اليوم",
    energyNone: "اسحب ورقة اليوم",
    deck: "المجموعة",
    streakLine: (n: number) => `سلسلة البصيرة اليومية: يوم ${Math.min(n, 7)}/7`,
    select: "اختر نوع القراءة",
    selectEn: "// SELECT SPREAD",
    paths: (n: number) => `${n} مسارات كشف`,
    cardsN: (n: number) => (n === 1 ? "ورقة 1" : `${n} أوراق`),
    chamberTitle: "المحراب",
    chamberText: "تنفّس، واستحضر سؤالك، ثم اسحب ورقة اليوم",
    meditate: "تأمّل ٣٠ ثانية",
    meditating: "قبل قراءتك",
    balanceLine: (n: number) => `رصيدك: ${n} PING`,
    topUp: "شحن المحفظة",
    tapNext: "اضغط للمتابعة",
    skip: "إلى الخلاصة",
    prev: "السابق",
    replay: "أعد القراءة",
  },
  en: {
    room: "The reading room",
    begin: "Begin a reading",
    choose: "Choose your reading",
    free: "Free today",
    seenToday: "Today's reading",
    ping: (n: number) => `${n} Ping`,
    history: "My readings",
    yourQuestion: "What is your question?",
    questionHint: "Write what is on your mind in your own words… the clearer it is, the truer the reading.",
    optional: "(optional)",
    next: "Continue",
    listening: "The reader is listening…",
    clarifyHint: "Answer if you like, or continue.",
    suggested: "Suggested reading",
    cards: (n: number) => (n === 1 ? "1 card" : `${n} cards`),
    startFor: (n: number) => (n > 0 ? `Begin the reading — ${n} Ping` : "Begin the reading"),
    needPing: (n: number) => `You need ${n} Ping for this reading.`,
    getPing: "Get Ping",
    focus: "Hold your question in mind… then shuffle, cut if you wish, and choose your cards yourself.",
    shuffle: "Shuffle",
    cut: "Cut",
    cutPick: "Choose where to cut",
    pickN: (left: number) => (left === 1 ? "Choose one last card" : `Choose ${left} cards`),
    locked: "Chosen cards are locked and never change.",
    reveal: "Reveal the next card",
    revealOne: "Reveal your card",
    revealAll: "Reveal all",
    studying: "The reader is studying your cards…",
    reversed: "Reversed",
    upright: "Upright",
    position: "Position",
    symbolism: "Symbolism",
    meaning: "In your reading",
    contributes: "What it adds",
    bigPicture: "The bigger picture",
    tensions: "Tensions",
    strongest: "The strongest cards",
    overlooked: "What you may be overlooking",
    guidance: "Guidance and direction",
    takeaway: "The takeaway",
    watch: "Pay attention to",
    direction: "A possible direction",
    patterns: "Patterns in the draw",
    ask: "Ask the reader",
    askHint: "e.g. Why did this card appear? What if I choose the other path?",
    send: "Send",
    left: (n: number) => `${n} questions left`,
    noMore: "That's all the questions for this reading. You can start a new one any time.",
    clarify: "Draw a clarification card",
    clarifyAsk: "Which aspect would you like clarified?",
    clarifyWhy: "One clarification card is drawn from the remaining deck to shed light on one aspect — your original cards stay as they are.",
    clarifyPick: "Choose a card from the remaining deck",
    clarifyLeft: (n: number) => `${n} left`,
    title: "Name this reading",
    save: "Save",
    saved: "Saved in My readings ✓",
    newReading: "New reading",
    mute: "Mute",
    unmute: "Sound on",
    disclaimer: "Tarot here is for reflection and entertainment — not a certain prediction, and no substitute for professional advice.",
    fallback: "The reader is unavailable right now, so this reading uses the cards' traditional meanings.",
    error: "Something went wrong. Please try again.",
    back: "Back",
    readingFor: "Your question",
    general: "A general reading",
    offer: "Draw a clarification card",
    exit: "Exit",
    layoutLabel: "Celestial layout:",
    askStars: "What do you ask the stars?",
    arena1: "The single-card field",
    arena3: "The three-position field",
    arena5: "The five-card field",
    arena10: "The Celtic Cross field",
    lockedN: "locked",
    allChosen: "Your cards are chosen",
    revealCta: "Reveal and read",
    pickMore: (n: number) => (n === 1 ? "Choose one last card" : `Choose ${n} cards`),
    freeWord: "Free",
    serverLocked: "cards are locked on the server and never change",
    subtitle: "MYSTIC SANCTUARY // CH.04",
    energy: "Today's energy",
    energyNone: "draw today's card",
    deck: "Deck",
    streakLine: (n: number) => `Daily insight streak: day ${Math.min(n, 7)}/7`,
    select: "Choose your reading",
    selectEn: "// SELECT SPREAD",
    paths: (n: number) => `${n} paths`,
    cardsN: (n: number) => (n === 1 ? "1 card" : `${n} cards`),
    chamberTitle: "The Arcane Chamber",
    chamberText: "Breathe, hold your question in mind, then draw today's card",
    meditate: "30-second ritual",
    meditating: "before your reading",
    balanceLine: (n: number) => `Your balance: ${n} PING`,
    topUp: "Top up",
    tapNext: "Tap for next",
    skip: "To the end",
    prev: "Previous",
    replay: "Replay",
  },
};

const SUIT_ROMAN = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI"];

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

function CardBack({ back }: { back: string | null }) {
  return back ? <img className="tr-img" src={back} alt="" draggable={false} /> : <span className="tr-back-art" aria-hidden="true" />;
}

function CardFace({ card, lang }: { card: PublicCard; lang: Lang }) {
  if (card.image) return <img className="tr-img" src={card.image} alt={lang === "ar" ? card.nameAr : card.nameEn} draggable={false} />;
  const num = card.suit === "major" ? SUIT_ROMAN[card.number] : card.number <= 10 ? String(card.number === 1 ? "A" : card.number) : "";
  return (
    <span className="tr-face-art">
      <small>{num}</small>
      <b aria-hidden="true">{card.emoji}</b>
      <span>{lang === "ar" ? card.nameAr : card.nameEn}</span>
    </span>
  );
}

function FlipCard({ pick, open, back, lang, onClick, label }: { pick: ViewPick | null; open: boolean; back: string | null; lang: Lang; onClick?: () => void; label?: string }) {
  return (
    <button type="button" className={`tr-card${open ? " tr-open" : ""}${pick?.r ? " tr-rev" : ""}${pick ? "" : " tr-empty"}`} onClick={onClick} disabled={!onClick} aria-label={label}>
      <span className="tr-inner">
        <span className="tr-side tr-back">
          <CardBack back={back} />
        </span>
        <span className="tr-side tr-front">{pick?.card ? <CardFace card={pick.card} lang={lang} /> : null}</span>
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// The reading table: cards at their spread positions (the Celtic Cross keeps its traditional shape)
// ---------------------------------------------------------------------------

function Table({ view, open, back, lang, onCard, fresh }: { view: TarotView; open: Set<string>; back: string | null; lang: Lang; onCard: (pos: Position, i: number) => void; fresh?: string | null }) {
  const grid = view.positions.some((p) => p.y > 1);
  const cols = Math.max(...view.positions.map((p) => p.x));
  const rows = Math.max(...view.positions.map((p) => p.y));
  const table = (
    <div className={`tr-table${grid ? " tr-grid" : ""} tr-n${view.positions.length}`} dir="ltr" style={grid ? { gridTemplateColumns: `repeat(${cols}, var(--tr-w))`, gridTemplateRows: `repeat(${rows}, calc(var(--tr-w) * 1.62))` } : undefined}>
      {view.positions.map((p, i) => {
        const pick = view.picks.find((x) => x.pos === p.key) ?? null;
        const isNext = !pick && view.positions.findIndex((q) => !view.picks.some((x) => x.pos === q.key)) === i;
        return (
          <div key={p.key} id={`tr-spot-${p.key}`} className={`tr-spot${p.rotate ? " tr-cross" : ""}${fresh === `pick:${p.key}` ? " tr-fresh" : ""}`} style={grid ? { gridColumn: p.x, gridRow: p.y } : undefined}>
            {pick ? (
              <>
                <FlipCard pick={pick} open={open.has(p.key)} back={back} lang={lang} onClick={() => onCard(p, i)} label={`${i + 1}. ${lang === "ar" ? p.ar : p.en}`} />
                {!open.has(p.key) && !grid ? <span className="tr-lockchip">✓ {lang === "ar" ? "مثبتة" : "Locked"}</span> : null}
              </>
            ) : (
              <span className={`tr-slot${isNext ? " tr-slot-next" : ""}`}>
                <i aria-hidden="true">✧</i>
                {!grid ? (
                  <>
                    <b>{lang === "ar" ? "اسحب ورقة هنا" : "Draw a card here"}</b>
                    <small>SLOT #{String(i + 1).padStart(2, "0")}</small>
                  </>
                ) : null}
              </span>
            )}
            {grid ? (
              <i className="tr-badge">{i + 1}</i>
            ) : (
              <small className="tr-pos">
                <i>{String(i + 1).padStart(2, "0")}</i> {lang === "ar" ? p.ar : p.en}
              </small>
            )}
          </div>
        );
      })}
    </div>
  );
  if (!grid) return table;
  return (
    <div className="tr-tablewrap">
      {table}
      <ol className="tr-legend">
        {view.positions.map((p, i) => (
          <li key={p.key} className={open.has(p.key) ? "tr-legend-open" : ""}>
            <i>{i + 1}</i> {lang === "ar" ? p.ar : p.en}
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The face-down deck to choose from
// ---------------------------------------------------------------------------

function DeckFan({ size, taken, back, onPick, shuffling, disabled }: { size: number; taken: number[]; back: string | null; onPick: (slot: number) => void; shuffling: number; disabled: boolean }) {
  // Random scatter offsets for the shuffle animation (new on every shuffle).
  const scatter = useMemo(() => Array.from({ length: size }, () => ({ dx: Math.round(Math.random() * 160 - 80), dy: Math.round(Math.random() * 60 - 30), rot: Math.round(Math.random() * 50 - 25), d: Math.round(Math.random() * 180) })), [size, shuffling]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = [0, 1, 2].map((r) => Array.from({ length: Math.ceil(size / 3) }, (_, i) => r * Math.ceil(size / 3) + i).filter((s) => s < size));
  return (
    <div className={`tr-deck${shuffling ? " tr-shuffling" : ""}`} key={shuffling} dir="ltr">
      {rows.map((row, r) => (
        <div className="tr-row" key={r}>
          {row.map((slot, i) => {
            const gone = taken.includes(slot);
            const mid = (row.length - 1) / 2;
            const s = scatter[slot];
            return (
              <button
                key={slot}
                type="button"
                className={`tr-dcard${gone ? " tr-gone" : ""}`}
                style={{ ["--rot" as string]: `${(i - mid) * 1.5}deg`, ["--ty" as string]: `${Math.round(((i - mid) / Math.max(mid, 1)) ** 2 * 22)}px`, ["--dx" as string]: `${s.dx}px`, ["--dy" as string]: `${s.dy}px`, ["--sr" as string]: `${s.rot}deg`, ["--dl" as string]: `${s.d}ms` }}
                onClick={() => onPick(slot)}
                disabled={gone || disabled}
                aria-label={`#${slot + 1}`}
              >
                <CardBack back={back} />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

const paras = (t: string) => t.split(/\n+/).filter(Boolean).map((p, i) => <p key={i}>{p}</p>);

// ---------------------------------------------------------------------------
// The room
// ---------------------------------------------------------------------------

export function TarotRoom({ locale, config, initial, balance: startBalance }: { locale: Lang; config: RoomConfig; initial: TarotView | null; balance: number }) {
  const u = T[locale];
  const L = (o: { ar: string; en: string }) => (locale === "ar" ? o.ar : o.en);
  const [stage, setStage] = useState<"welcome" | "table" | "reading">(initial ? (initial.complete && initial.revealed ? "reading" : "table") : "welcome");
  const [view, setView] = useState<TarotView | null>(initial);
  const [balance, setBalance] = useState(startBalance);
  const [spread, setSpread] = useState<SpreadId>("three");
  const [variant, setVariant] = useState("ppf");
  const [size, setSize] = useState(3);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [need, setNeed] = useState<number | null>(null);
  const [shuffling, setShuffling] = useState(0);
  const [cutting, setCutting] = useState(false);
  const [open, setOpen] = useState<Set<string>>(() => new Set(initial?.reading || (initial?.complete && initial.revealed) ? initial.positions.map((p) => p.key) : []));
  // The reading as chat bubbles: `step` bubbles are on screen, one more per tap.
  const [rawStep, setStep] = useState(0);
  const [typing, setTyping] = useState(false);
  const [pin, setPin] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const [ask, setAsk] = useState("");
  const [clarifyMode, setClarifyMode] = useState<"" | "aspect" | "pick">("");
  const [aspect, setAspect] = useState("");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [titleSaved, setTitleSaved] = useState(false);
  const [muted, setMutedState] = useState(false);
  // The 30-second breathing ritual (0 = closed; a new number restarts it).
  const [ritual, setRitual] = useState(0);
  const stopMusic = useRef<() => void>(() => undefined);
  const openRitual = () => {
    unlockSound();
    stopMusic.current();
    stopMusic.current = startRitualMusic(config.ritual?.track ?? null);
    setRitual((n) => n + 1);
  };
  const closeRitual = () => {
    stopMusic.current();
    stopMusic.current = () => undefined;
    setRitual(0);
  };
  // What just changed (a placed card, a new clarification card, a new reply): scrolled into view and highlighted.
  const [fresh, setFresh] = useState<string | null>(null);
  const [clarShown, setClarShown] = useState<number>(initial?.clarifiers.length ?? 0);
  const mark = (key: string, target: string, block: ScrollLogicalPosition = "center") => {
    setFresh(key);
    // Wait for the new element to render, then bring it into view.
    setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block }), 80);
    setTimeout(() => setFresh((f) => (f === key ? null : f)), 2600);
  };
  useEffect(() => () => (ambient(false), stopMusic.current()), []);
  const reqRead = useRef<string | null>(null);

  useEffect(() => setMutedState(isMuted()), []);

  const sizeOf = (s: SpreadId) => (s === "custom" ? size : s === "daily" ? 1 : s === "three" ? 3 : s === "celtic" ? 10 : 5);
  const priceOf = (s: SpreadId) => (s === "daily" ? (config.dailyDone ? 0 : config.prices.daily) : ((n) => (n >= 10 ? config.prices.p10 : n >= 5 ? config.prices.p5 : n >= 3 ? config.prices.p3 : config.prices.p1))(sizeOf(s)));

  const act = useCallback(
    async (body: Record<string, unknown>): Promise<TarotView | null> => {
      setError("");
      const r = await postJson<{ view: TarotView; balance?: number }>("/api/play/tarot", body);
      if (!r.ok) {
        if (r.error === "need_ping") setNeed(r.cost ?? 0);
        else if (!["taken", "locked"].includes(r.error)) setError(u.error);
        return null;
      }
      if (typeof r.data.balance === "number") setBalance(r.data.balance);
      setView(r.data.view);
      return r.data.view;
    },
    [u.error],
  );

  // As soon as every card is chosen, ask for the reading — it is prepared while the cards are being revealed.
  useEffect(() => {
    if (view && view.complete && view.revealed && !view.reading && reqRead.current !== view.id) {
      reqRead.current = view.id;
      void act({ action: "read", id: view.id });
    }
  }, [view, act]);

  const toggleMute = () => {
    unlockSound();
    setMuted(!muted);
    setMutedState(!muted);
  };

  // --- welcome → the table -----------------------------------------------------
  // Opening a reading is free: the server shuffles a full deck for it; the Ping is charged when the viewer reveals.
  const chooseSpread = async (sp: SpreadId) => {
    unlockSound();
    if (ritual) closeRitual();
    setSpread(sp);
    setNeed(null);
    setBusy(true);
    const startSize = sp === "custom" ? 3 : undefined;
    if (sp === "custom") setSize(3);
    const v = await act({ action: "start", spread: sp, variant: sp === "three" ? variant : undefined, size: startSize });
    setBusy(false);
    if (v) {
      setOpen(new Set(v.reading ? v.positions.map((p) => p.key) : []));
      setStep(0);
      setPin(null);
      setClarShown(v.clarifiers.length);
      setQuestion(v.question);
      setStage(v.complete && v.revealed ? "reading" : "table");
      cue("place");
    }
  };

  const changeLayout = async (o: { variant?: string; size?: number }) => {
    if (!view || view.picks.length || busy) return;
    if (o.variant) setVariant(o.variant);
    if (o.size) setSize(o.size);
    setBusy(true);
    await act({ action: "layout", id: view.id, ...o });
    setBusy(false);
  };

  // All cards chosen: pay (or free) and reveal them one after another; the reading is asked for meanwhile.
  const reveal = async () => {
    if (!view || !view.complete || busy) return;
    unlockSound();
    setNeed(null);
    setBusy(true);
    const r = await postJson<{ view: TarotView; balance: number }>("/api/play/tarot", { action: "reveal", id: view.id, question });
    setBusy(false);
    if (!r.ok) {
      if (r.error === "need_ping") setNeed(r.cost ?? view.ping);
      else setError(u.error);
      return;
    }
    setBalance(r.data.balance);
    setView(r.data.view);
    setStep(0);
    setPin(null);
    setStage("reading");
    setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 60);
    const v = r.data.view;
    cue("flip");
    v.positions.forEach((p, i) =>
      setTimeout(() => {
        setOpen((st) => new Set([...st, p.key]));
        if (i === v.positions.length - 1) cue("reveal");
        else cue("flip");
      }, 450 + i * 420),
    );
  };

  // --- deck -----------------------------------------------------------------
  const doShuffle = async () => {
    if (!view || !view.canShuffle || busy) return;
    unlockSound();
    cue("shuffle");
    setShuffling((n) => n + 1);
    await act({ action: "shuffle", id: view.id });
  };
  const doCut = async (pile: number) => {
    if (!view) return;
    cue("cut");
    setCutting(false);
    setShuffling((n) => n + 1);
    await act({ action: "cut", id: view.id, at: Math.round((view.deckSize / 3) * pile) });
  };
  const doPick = async (slot: number) => {
    if (!view || busy) return;
    unlockSound();
    cue("pick");
    setBusy(true);
    if (clarifyMode === "pick") {
      const v = await act({ action: "clarify", id: view.id, slot, aspect });
      setBusy(false);
      if (v) {
        setClarifyMode("");
        setAspect("");
        const i = v.clarifiers.length - 1;
        mark(`clar:${i}`, `tr-x${i}`, "start");
        setPin(`x${i}`);
        // The card lands face down, then turns over once it's on screen.
        setTimeout(() => {
          cue("flip");
          setClarShown(v.clarifiers.length);
          setTimeout(() => cue("reveal"), 380);
        }, 700);
      }
      return;
    }
    const before = new Set(view.picks.map((p) => p.pos));
    const v = await act({ action: "pick", id: view.id, slot });
    setBusy(false);
    if (v) {
      cue("place");
      const placed = v.picks.find((p) => !before.has(p.pos));
      if (placed) mark(`pick:${placed.pos}`, `tr-spot-${placed.pos}`);
    }
  };

  const allOpen = view ? view.positions.every((p) => open.has(p.key)) : false;

  const onCard = (_pos: Position, _i: number) => undefined;

  // --- the reading, bubble by bubble -------------------------------------------------
  const bg = config.readingBg ?? config.chamber;
  const beats = useMemo(() => (view ? readingBeats(view, locale) : []), [view, locale]);
  const step = Math.min(rawStep, beats.length);
  const ready = !!view?.reading && allOpen;
  const done = ready && step >= beats.length && !typing;
  const waiting = typing || (allOpen && !!view && !view.reading);
  const advance = useCallback(() => {
    if (typing || step >= beats.length) return;
    setTyping(true);
    setPin(null);
    setTimeout(() => {
      setTyping(false);
      setStep((n) => Math.min(n, beats.length) + 1);
      cue("place");
    }, 420);
  }, [typing, step, beats.length]);
  // The first bubble comes on its own once the cards are face up and the reading is in.
  useEffect(() => {
    if (stage === "reading" && ready && rawStep === 0 && !typing) advance();
  }, [stage, ready, rawStep, typing, advance]);
  useEffect(() => {
    if (stage !== "reading" || done) return;
    const key = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (el && /^(INPUT|TEXTAREA)$/.test(el.tagName)) return;
      if (e.key === " " || e.key === "Enter" || e.key === "ArrowDown") {
        e.preventDefault();
        advance();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [stage, done, advance]);
  useEffect(() => {
    if (stage === "reading") logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [stage, step, typing, done]);
  const onStageTap = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, a, input, textarea, label")) return;
    if (!done) advance();
  };
  // The card in the spotlight: the one the current bubble talks about, or the one tapped.
  const spot = (() => {
    if (!view) return null;
    const beatCard = step > 0 && !typing ? beats[step - 1]?.card : null;
    const key = pin ?? (beatCard != null ? `c${beatCard}` : view.positions.length === 1 ? "c0" : null);
    if (!key) return null;
    const i = Number(key.slice(1));
    if (key[0] === "x") {
      const c = view.clarifiers[i];
      return c ? { key, pick: c.pick, open: i < clarShown, label: L(c.position) } : null;
    }
    const pos = view.positions[i];
    if (!pos) return null;
    return { key, pick: view.picks.find((x) => x.pos === pos.key) ?? null, open: open.has(pos.key), label: `${i + 1} · ${L(pos)}` };
  })();

  // --- follow-up and clarification ------------------------------------------------
  const sendAsk = async () => {
    if (!view || !ask.trim() || busy) return;
    const text = ask;
    setAsk("");
    setBusy(true);
    setView({ ...view, chat: [...view.chat, { from: "you", text, at: new Date().toISOString() }] });
    const v = await act({ action: "ask", id: view.id, text });
    setBusy(false);
    if (v) {
      const i = v.chat.length - 1;
      cue("reveal");
      mark(`msg:${i}`, `tr-m${i}`);
    }
  };
  const saveTitle = async () => {
    if (!view) return;
    const r = await postJson("/api/play/tarot", { action: "rename", id: view.id, title });
    if (r.ok) setTitleSaved(true);
  };
  const reset = () => {
    if (ritual) closeRitual();
    setStage("welcome");
    setView(null);
    setClarShown(0);
    setFresh(null);
    setQuestion("");
    setOpen(new Set());
    setStep(0);
    setPin(null);
    setTitle("");
    setTitleSaved(false);
    setClarifyMode("");
    reqRead.current = null;
  };

  const Header = (
    <div className="tr-top tr-bar">
      {stage !== "welcome" ? (
        <button type="button" className="tr-esc" onClick={reset}>
          {locale === "ar" ? "›" : "‹"} {u.back}
        </button>
      ) : (
        <Link className="tr-esc" href="/today">
          {locale === "ar" ? "›" : "‹"} <small>ESC</small> {u.exit}
        </Link>
      )}
      <span className="tr-bar-title">
        <b>✦ {u.room}</b>
        <small dir="ltr">{u.subtitle}</small>
      </span>
      <span className="tr-top-end">
        <button type="button" className="tr-icon" onClick={toggleMute} aria-label={muted ? u.unmute : u.mute}>
          {muted ? "🔇" : "🔊"}
        </button>
        <Link className="tr-pingpill" href="/wallet">
          <small>PING</small> <b>{balance}</b> <span aria-hidden="true">🪙</span>
        </Link>
      </span>
    </div>
  );

  const left = view ? view.positions.length - view.picks.length : 0;

  return (
    <div className="tr" data-stage={stage}>
      <div className="tr-smoke" aria-hidden="true" />
      {stage !== "reading" ? Header : null}

      {stage === "welcome" ? (
        <section className="tr-welcome tr-fade">
          <div className="tr-host">
            <div className="tr-host-top">
              <span className="tr-host-pic">
                {config.readerImage ? <img src={config.readerImage} alt="" /> : <span aria-hidden="true">☾</span>}
                <i className="tr-host-badge">● {locale === "ar" ? "عرّافة" : "Oracle"}</i>
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="tr-host-name">
                  <b>{config.readerName}</b>
                  <span className="tr-host-title">{config.readerTitle}</span>
                </div>
                <p className="tr-host-quote">«{config.greeting}»</p>
                <div className="tr-host-meta">
                  <span>
                    <small>{u.energy}:</small> <b>{config.todayWord ?? u.energyNone} ✦</b>
                  </span>
                  <span>
                    <small>{u.deck}:</small> <b>{config.deckName}</b>
                  </span>
                </div>
              </div>
            </div>
            <div className="tr-host-foot">
              <span>
                🔥 {u.streakLine(config.streak)}
              </span>
              <span className="tr-dots7" aria-hidden="true">
                {Array.from({ length: 7 }, (_, i) => (
                  <i key={i} className={i < Math.min(config.streak, 7) ? "on" : ""} />
                ))}
              </span>
            </div>
          </div>

          <div className="tr-sec">
            <h2>
              <span className="tr-sec-bar" aria-hidden="true" />
              {u.select} <small>{u.selectEn}</small>
            </h2>
            <span className="tr-sec-chip">{u.paths(SPREADS.length)}</span>
          </div>

          <div className="tr-spreads">
            {SPREADS.map((s) => {
              const look = SPREAD_LOOK[s.id];
              const price = priceOf(s.id);
              const isDaily = s.id === "daily";
              const art = config.spreadArt[s.id];
              const tag = isDaily ? (config.dailyDone ? (locale === "ar" ? "قرأتها اليوم" : "Seen today") : `${look.tagEn.toUpperCase()} • ${look.tagAr}`) : `${look.tagEn.toUpperCase()} • ${look.tagAr}`;
              const cards = s.id === "custom" ? null : sizeOf(s.id);
              return (
                <article key={s.id} className={`tr-sp tr-tone-${look.tone}${art ? " tr-sp-hasart" : ""}`}>
                  {art ? (
                    <span className="tr-sp-bg" aria-hidden="true">
                      <img src={art} alt="" />
                    </span>
                  ) : null}
                  <span className="tr-ribbon">{tag}</span>
                  <div className="tr-sp-top">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="tr-sp-head">
                        <h3>{L({ ar: s.ar, en: s.en })}</h3>
                        <span className="tr-sp-price">{price} 🪙</span>
                      </div>
                      <p>{L({ ar: s.blurbAr, en: s.blurbEn })}</p>
                    </div>
                    {art ? null : (
                      <span className="tr-sp-art">
                        <span aria-hidden="true">{s.emoji}</span>
                      </span>
                    )}
                  </div>
                  <div className="tr-sp-foot">
                    <span className="tr-sp-meta">
                      <b>{cards ? u.cardsN(cards) : locale === "ar" ? "١–١٠ أوراق" : "1–10 cards"}</b> · {L({ ar: look.metaAr, en: look.metaEn })}
                    </span>
                    <button type="button" className="tr-sp-cta" onClick={() => chooseSpread(s.id)} disabled={busy}>
                      <b>{L({ ar: look.ctaAr, en: look.ctaEn })}</b>
                      <small>{locale === "ar" ? "◂" : "▸"} {price > 0 ? `${price} PING` : isDaily ? (locale === "ar" ? "مجاناً" : "FREE") : ""}</small>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="tr-chamber">
            {config.chamber.media ? config.chamber.isVideo ? <video src={config.chamber.media} autoPlay muted loop playsInline aria-hidden="true" /> : <img src={config.chamber.media} alt="" /> : <span className="tr-chamber-art" aria-hidden="true" />}
            <span className="tr-chamber-shade" />
            <div className="tr-chamber-body">
              <span>
                <small>{u.chamberTitle.toUpperCase()}</small>
                <b>{u.chamberText}</b>
              </span>
              <button type="button" className="tr-meditate" onClick={openRitual}>
                <i className="tr-meditate-dot" aria-hidden="true" />
                <span>
                  {u.meditate}
                  <small>{u.meditating}</small>
                </span>
              </button>
            </div>
          </div>

          <div className="tr-wallet-line">
            <span>{u.balanceLine(balance)}</span> · <Link href="/wallet">+ {u.topUp}</Link> · <Link href="/tarot/history">{u.history}</Link>
          </div>
          <p className="tr-note">{u.disclaimer}</p>
        </section>
      ) : null}

      {stage === "table" && view ? (
        <section className="tr-session tr-fade">
          <div className="tr-host tr-host-compact">
            <div className="tr-host-top">
              <span className="tr-host-pic tr-host-round">
                {config.readerImage ? <img src={config.readerImage} alt="" /> : <span aria-hidden="true">☾</span>}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="tr-host-name">
                  <b>
                    {config.readerName} — {config.readerTitle}
                  </b>
                  <i className="tr-live-dot" aria-hidden="true" />
                  <span className="tr-host-title tr-mono">{SPREAD_LOOK[view.spread].tagEn.toUpperCase()}</span>
                </div>
                <p className="tr-host-quote tr-plain">«{config.greeting}»</p>
              </div>
            </div>

            <div className="tr-layout">
              <div className="tr-layout-head">
                <span>🔮 {u.layoutLabel}</span>
                <small className="tr-mono">CARD SPREAD-{view.size}</small>
              </div>
              <div className="tr-pills">
                <span className="tr-pill tr-pill-on">✦ {L(SPREADS.find((x) => x.id === view.spread)!)}</span>
                {view.spread === "three"
                  ? SPREADS.find((x) => x.id === "three")!.variants!.map((v) => (
                      <button key={v.key} type="button" className={`tr-pill${(view.variant ?? "ppf") === v.key ? " tr-pill-sel" : ""}`} onClick={() => changeLayout({ variant: v.key })} disabled={view.picks.length > 0 || busy}>
                        {L(v)}
                      </button>
                    ))
                  : view.spread === "custom"
                    ? [1, 3, 5, 10].map((n) => (
                        <button key={n} type="button" className={`tr-pill${view.size === n ? " tr-pill-sel" : ""}`} onClick={() => changeLayout({ size: n })} disabled={view.picks.length > 0 || busy}>
                          {u.cards(n)}
                        </button>
                      ))
                    : view.positions.map((p) => (
                        <span key={p.key} className="tr-pill">
                          {L(p)}
                        </span>
                      ))}
              </div>
            </div>

            {view.spread !== "daily" ? (
              <label className="tr-label tr-ask-star">
                <span>
                  {u.askStars} <small>{view.spread === "custom" ? "" : u.optional}</small>
                </span>
                <textarea value={question} onChange={(e) => setQuestion(e.target.value.slice(0, 300))} maxLength={300} rows={2} placeholder={u.questionHint} />
                <small className="tr-mono tr-count-chars">{question.length}/300</small>
              </label>
            ) : null}
          </div>

          <div className="tr-sec">
            <h2>
              ⚡ {view.positions.length === 1 ? u.arena1 : view.positions.length === 3 ? u.arena3 : view.positions.length === 5 ? u.arena5 : u.arena10}
            </h2>
            <span className="tr-sec-chip tr-mono">
              {view.picks.length}/{view.positions.length} {u.lockedN}
            </span>
          </div>
          <Table view={view} open={open} back={config.back} lang={locale} onCard={onCard} fresh={fresh} />

          <div className="tr-deckzone">
            <p className="tr-focus">{u.focus}</p>
            <div className="tr-actions">
              <button type="button" className="tr-act" onClick={doShuffle} disabled={!view.canShuffle || busy}>
                <ShuffleIcon key={shuffling} active={shuffling > 0} /> {u.shuffle}
              </button>
              <button type="button" className={`tr-act${cutting ? " tr-act-on" : ""}`} onClick={() => setCutting((c) => !c)} disabled={!view.canShuffle || busy} aria-pressed={cutting}>
                <CutIcon active={cutting} /> {u.cut}
              </button>
            </div>
            {cutting ? (
              <div className="tr-cut">
                <small>{u.cutPick}</small>
                <div>
                  {[1, 2].map((pile) => (
                    <button key={pile} type="button" onClick={() => doCut(pile)} aria-label={`${u.cut} ${pile}`}>
                      <span className="tr-pile" />
                      <span className="tr-pile tr-pile2" />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <p className="tr-count">
              <i className="tr-live-dot tr-dot-gold" aria-hidden="true" /> {left > 0 ? u.pickN(left) : u.allChosen} <small>· {u.locked}</small>
            </p>
            {left > 0 ? <DeckFan size={view.deckSize} taken={view.taken} back={config.back} onPick={doPick} shuffling={shuffling} disabled={busy} /> : null}
          </div>

          {need != null ? (
            <p className="tr-warn">
              {u.needPing(need)} <Link href="/wallet">{u.getPing} →</Link>
            </p>
          ) : null}
          {error ? <p className="tr-warn">{error}</p> : null}

          <button type="button" className="tr-cta" onClick={reveal} disabled={!view.complete || busy}>
            <span className="tr-cta-star" aria-hidden="true">✦</span>
            <span className="tr-cta-text">
              <b>{view.complete ? u.revealCta : u.pickMore(left)}</b>
              <small>{view.ping > 0 ? u.ping(view.ping) : u.freeWord}</small>
            </span>
            <span className="tr-cta-price">
              <b>{view.ping}</b>
              <span aria-hidden="true">🪙</span>
            </span>
          </button>
          <p className="tr-footnote tr-mono">WATCHAT TAROT ENGINE · 🔒 {u.serverLocked}</p>
        </section>
      ) : null}

      {ritual ? (
        <Ritual
          key={ritual}
          lang={locale}
          media={config.chamber.media}
          isVideo={config.chamber.isVideo}
          trackName={config.ritual?.name || null}
          dailyDone={Boolean(config.dailyDone)}
          onClose={closeRitual}
          onAgain={() => setRitual((n) => n + 1)}
          onDraw={() => {
            closeRitual();
            void chooseSpread(config.dailyDone ? "three" : "daily");
          }}
        />
      ) : null}

      {stage === "reading" && view ? (
        <div className="trv" onClick={onStageTap}>
          <div className="trv-bg" aria-hidden="true">
            {bg?.media ? bg.isVideo ? <video src={bg.media} autoPlay muted loop playsInline /> : <img src={bg.media} alt="" /> : <span className="trv-bg-fallback" />}
          </div>
          {Header}

          <div className={`trv-stage${spot ? " trv-one" : ""}`}>
            {spot ? (
              <div className="trv-big" key={spot.key}>
                <FlipCard pick={spot.pick} open={spot.open} back={config.back} lang={locale} />
                <small className="trv-big-pos">{spot.label}</small>
              </div>
            ) : null}
            <div className={`trv-row trv-n${Math.min(view.positions.length, 10)}`} dir="ltr">
              {view.positions.map((p, i) => {
                const pick = view.picks.find((x) => x.pos === p.key) ?? null;
                return (
                  <div key={p.key} role="button" tabIndex={0} className={`trv-mini${spot?.key === `c${i}` ? " trv-on" : ""}`} onClick={(e) => (e.stopPropagation(), open.has(p.key) && setPin(pin === `c${i}` ? null : `c${i}`))} aria-label={`${i + 1}. ${L(p)}`}>
                    <FlipCard pick={pick} open={open.has(p.key)} back={config.back} lang={locale} />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="trv-log" ref={logRef}>
            {view.question && step <= 1 ? (
              <div className="trv-msg trv-you">
                <p>{view.question}</p>
              </div>
            ) : null}
            {/* One bubble at a time: each tap replaces it with the next. */}
            {step > 0 && !typing
              ? [beats[step - 1]].map((b) => (
                  <div key={b.key} className={`trv-msg trv-reader trv-k-${b.kind}${done ? "" : " trv-new"}`}>
                    <span className="trv-who">
                      {config.readerImage ? <img src={config.readerImage} alt="" /> : <i aria-hidden="true">☾</i>}
                      {config.readerName}
                    </span>
                    {b.sub ? <small className="trv-sub">{b.sub}</small> : null}
                    {b.title ? <b className="trv-title">{b.title}</b> : null}
                    <p>{b.text}</p>
                  </div>
                ))
              : null}
            {waiting ? (
              <div className="trv-msg trv-reader trv-typing" aria-label={u.studying}>
                <span />
                <span />
                <span />
              </div>
            ) : null}
            {!allOpen || !view.reading ? (allOpen && !view.reading ? <p className="trv-hint">{u.studying}</p> : null) : null}

            {done ? (
              <>
                {view.clarifiers.map((c, i) => (
                  <div key={i} id={`tr-x${i}`} className={`trv-msg trv-reader trv-clar${fresh === `clar:${i}` ? " tr-fresh" : ""}`}>
                    <div className="trv-clar-card">
                      <FlipCard pick={c.pick} open={i < clarShown} back={config.back} lang={locale} onClick={i < clarShown ? () => setPin(pin === `x${i}` ? null : `x${i}`) : undefined} />
                    </div>
                    <div>
                      <small className="trv-sub">
                        {L(c.position)}
                        {c.aspect ? ` · ${c.aspect}` : ""}
                      </small>
                      {i < clarShown ? (
                        <b className="trv-title">
                          {c.pick.card ? L({ ar: c.pick.card.nameAr, en: c.pick.card.nameEn }) : ""} · {c.pick.r ? u.reversed : u.upright}
                        </b>
                      ) : null}
                      {c.reading && i < clarShown ? (
                        <>
                          {c.reading.symbolism ? <p className="trv-sym">{c.reading.symbolism}</p> : null}
                          {paras(c.reading.meaning)}
                          {c.reading.contribution ? <p className="trv-adds">✦ {c.reading.contribution}</p> : null}
                        </>
                      ) : (
                        <p className="trv-hint">{u.studying}</p>
                      )}
                    </div>
                  </div>
                ))}

                {view.chat.map((m: ChatMsg, i) => (
                  <div key={i} id={`tr-m${i}`} className={`trv-msg ${m.from === "you" ? "trv-you" : "trv-reader"}${fresh === `msg:${i}` ? " tr-fresh" : ""}`}>
                    {paras(m.text)}
                    {m.offer && view.clarifiersLeft > 0 && !clarifyMode ? (
                      <button type="button" className="tr-ghost tr-btn" onClick={() => setClarifyMode("aspect")}>
                        ✦ {u.offer}
                      </button>
                    ) : null}
                  </div>
                ))}
                {busy && !clarifyMode ? (
                  <div className="trv-msg trv-reader trv-typing">
                    <span />
                    <span />
                    <span />
                  </div>
                ) : null}

                <div className="trv-dock">
                  {clarifyMode === "aspect" ? (
                    <div className="tr-panel">
                      <p className="tr-note">{u.clarifyWhy}</p>
                      <label className="tr-label">
                        {u.clarifyAsk}
                        <input value={aspect} onChange={(e) => setAspect(e.target.value)} maxLength={300} />
                      </label>
                      <span className="tr-row-inline">
                        <button type="button" className="tr-gold" onClick={() => setClarifyMode("pick")}>
                          {u.next}
                        </button>
                        <button type="button" className="tr-ghost tr-btn" onClick={() => setClarifyMode("")}>
                          {u.back}
                        </button>
                      </span>
                    </div>
                  ) : clarifyMode === "pick" ? (
                    <div className="trv-pickdeck">
                      <p className="tr-count">{u.clarifyPick}</p>
                      <DeckFan size={view.deckSize} taken={view.taken} back={config.back} onPick={doPick} shuffling={shuffling} disabled={busy} />
                    </div>
                  ) : (
                    <>
                      {view.followupsLeft > 0 ? (
                        <div className="trv-ask">
                          <textarea value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={500} rows={1} placeholder={`${u.ask}…`} onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), void sendAsk())} />
                          <button type="button" className="trv-send" onClick={sendAsk} disabled={busy || !ask.trim()} aria-label={u.send}>
                            {locale === "ar" ? "◀" : "▶"}
                          </button>
                        </div>
                      ) : (
                        <p className="trv-hint">{u.noMore}</p>
                      )}
                      <div className="trv-chips">
                        {view.followupsLeft > 0 ? <small>{u.left(view.followupsLeft)}</small> : null}
                        {view.clarifiersLeft > 0 ? (
                          <button type="button" className="trv-chip" onClick={() => setClarifyMode("aspect")}>
                            ✦ {u.clarify} ({u.clarifyLeft(view.clarifiersLeft)})
                          </button>
                        ) : null}
                        <button type="button" className="trv-chip" onClick={() => setStep(0)}>
                          ↺ {u.replay}
                        </button>
                      </div>
                      <div className="trv-save">
                        <input value={title} onChange={(e) => (setTitle(e.target.value), setTitleSaved(false))} maxLength={80} placeholder={u.title} aria-label={u.title} />
                        <button type="button" className="trv-chip" onClick={saveTitle}>
                          {titleSaved ? "✓" : u.save}
                        </button>
                      </div>
                      <div className="trv-chips">
                        <button type="button" className="tr-gold" onClick={reset}>
                          ✦ {u.newReading}
                        </button>
                        <Link className="tr-ghost tr-btn" href="/tarot/history">
                          {u.history}
                        </Link>
                      </div>
                      <p className="trv-disc">{u.disclaimer}</p>
                    </>
                  )}
                </div>
              </>
            ) : null}
            {error ? <p className="tr-warn">{error}</p> : null}
          </div>

          {!done && step > 0 && step < beats.length ? (
            <div className="trv-tapbar">
              <button type="button" className="trv-skip" onClick={() => step > 1 && setStep(step - 1)} disabled={step <= 1 || typing} aria-label={u.prev}>
                {locale === "ar" ? "›" : "‹"}
              </button>
              <span className="trv-tap">
                {u.tapNext} <small dir="ltr">{step}/{beats.length}</small> <i aria-hidden="true">⌄</i>
              </span>
              <button type="button" className="trv-skip" onClick={() => setStep(beats.length)} disabled={typing}>
                {u.skip} ⏭
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
