"use client";

// The reading room: welcome → consultation → deck (shuffle, cut, pick face down) → 3D reveal on the reading table →
// the reader's interpretation → follow-up conversation and clarification cards. Every card the viewer sees was
// picked by them and locked on the server first; this component never knows a card before it is picked.

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SPREADS, type Position, type SpreadId } from "@/lib/tarot/engine";
import type { ChatMsg, PublicCard, TarotView, ViewPick } from "@/lib/tarot/store";
import { postJson } from "../play/post";
import { cue, isMuted, setMuted, unlockSound } from "./sound";

export type RoomConfig = {
  readerName: string;
  greeting: string;
  readerImage: string | null;
  back: string | null;
  prices: { daily: number; p1: number; p3: number; p5: number; p10: number };
  dailyDone: string | null;
};

type Lang = "ar" | "en";
type Intake = { spread: SpreadId; size: number; category: string; clarifyingQuestion: string; reflection: string; sensitive: boolean };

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
        <span className="tr-side tr-front">{pick ? <CardFace card={pick.card} lang={lang} /> : null}</span>
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// The reading table: cards at their spread positions (the Celtic Cross keeps its traditional shape)
// ---------------------------------------------------------------------------

function Table({ view, open, back, lang, onCard }: { view: TarotView; open: Set<string>; back: string | null; lang: Lang; onCard: (pos: Position, i: number) => void }) {
  const grid = view.positions.some((p) => p.y > 1);
  const cols = Math.max(...view.positions.map((p) => p.x));
  const rows = Math.max(...view.positions.map((p) => p.y));
  const table = (
    <div className={`tr-table${grid ? " tr-grid" : ""} tr-n${view.positions.length}`} dir="ltr" style={grid ? { gridTemplateColumns: `repeat(${cols}, var(--tr-w))`, gridTemplateRows: `repeat(${rows}, calc(var(--tr-w) * 1.62))` } : undefined}>
      {view.positions.map((p, i) => {
        const pick = view.picks.find((x) => x.pos === p.key) ?? null;
        return (
          <div key={p.key} className={`tr-spot${p.rotate ? " tr-cross" : ""}`} style={grid ? { gridColumn: p.x, gridRow: p.y } : undefined}>
            <FlipCard pick={pick} open={open.has(p.key)} back={back} lang={lang} onClick={pick ? () => onCard(p, i) : undefined} label={`${i + 1}. ${lang === "ar" ? p.ar : p.en}`} />
            {grid ? (
              <i className="tr-badge">{i + 1}</i>
            ) : (
              <small className="tr-pos">
                <i>{i + 1}</i> {lang === "ar" ? p.ar : p.en}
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
                style={{ ["--rot" as string]: `${(i - mid) * 0.9}deg`, ["--dx" as string]: `${s.dx}px`, ["--dy" as string]: `${s.dy}px`, ["--sr" as string]: `${s.rot}deg`, ["--dl" as string]: `${s.d}ms` }}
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
  const [stage, setStage] = useState<"welcome" | "consult" | "deck" | "reading">(initial ? (initial.complete ? "reading" : "deck") : "welcome");
  const [view, setView] = useState<TarotView | null>(initial);
  const [balance, setBalance] = useState(startBalance);
  const [spread, setSpread] = useState<SpreadId>("three");
  const [variant, setVariant] = useState("ppf");
  const [size, setSize] = useState(3);
  const [question, setQuestion] = useState("");
  const [intake, setIntake] = useState<Intake | null>(null);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [need, setNeed] = useState<number | null>(null);
  const [shuffling, setShuffling] = useState(0);
  const [cutting, setCutting] = useState(false);
  const [open, setOpen] = useState<Set<string>>(() => new Set(initial?.reading ? initial.positions.map((p) => p.key) : []));
  const [focus, setFocus] = useState<number | null>(null);
  const [ask, setAsk] = useState("");
  const [clarifyMode, setClarifyMode] = useState<"" | "aspect" | "pick">("");
  const [aspect, setAspect] = useState("");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [titleSaved, setTitleSaved] = useState(false);
  const [muted, setMutedState] = useState(false);
  const reading = useRef<HTMLDivElement>(null);
  const reqRead = useRef<string | null>(null);

  useEffect(() => setMutedState(isMuted()), []);

  const def = SPREADS.find((s) => s.id === spread)!;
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
    if (view && view.complete && !view.reading && reqRead.current !== view.id) {
      reqRead.current = view.id;
      void act({ action: "read", id: view.id });
    }
  }, [view, act]);

  const toggleMute = () => {
    unlockSound();
    setMuted(!muted);
    setMutedState(!muted);
  };

  // --- welcome → consult ---------------------------------------------------
  const chooseSpread = async (s: SpreadId) => {
    unlockSound();
    setSpread(s);
    setIntake(null);
    setAnswer("");
    setNeed(null);
    if (s === "daily") {
      setBusy(true);
      const v = await act({ action: "start", spread: "daily" });
      setBusy(false);
      if (v) {
        setOpen(new Set(v.reading ? v.positions.map((p) => p.key) : []));
        setStage(v.complete ? "reading" : "deck");
      }
      return;
    }
    if (s === "custom") setSize(3);
    setStage("consult");
  };

  const listen = async () => {
    if (!question.trim()) return start();
    setBusy(true);
    const r = await postJson<{ intake: Intake }>("/api/play/tarot", { action: "intake", question });
    setBusy(false);
    if (r.ok) {
      setIntake(r.data.intake);
      if (spread === "custom") setSize(r.data.intake.size);
      if (!r.data.intake.clarifyingQuestion) return start(r.data.intake);
    } else return start();
  };

  const start = async (ik: Intake | null = intake) => {
    setBusy(true);
    const v = await act({ action: "start", spread, variant: spread === "three" ? variant : undefined, size: sizeOf(spread), question, clarifier: answer, category: ik?.category });
    setBusy(false);
    if (v) {
      setOpen(new Set());
      setStage("deck");
      cue("place");
    }
  };

  // --- deck -----------------------------------------------------------------
  const doShuffle = async () => {
    if (!view || !view.canShuffle) return;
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
        cue("flip");
        setTimeout(() => cue("reveal"), 350);
      }
      return;
    }
    const v = await act({ action: "pick", id: view.id, slot });
    setBusy(false);
    if (v) cue("place");
  };

  // --- reveal -----------------------------------------------------------------
  const revealNext = () => {
    if (!view) return;
    const next = view.positions.find((p) => !open.has(p.key));
    if (!next) return;
    cue("flip");
    setTimeout(() => cue("reveal"), 380);
    setOpen((s) => new Set([...s, next.key]));
    setFocus(view.positions.indexOf(next));
  };
  const revealAll = () => {
    if (!view) return;
    cue("flip");
    view.positions.forEach((p, i) => setTimeout(() => setOpen((s) => new Set([...s, p.key])), i * 260));
    setTimeout(() => cue("reveal"), view.positions.length * 260);
  };
  const allOpen = view ? view.positions.every((p) => open.has(p.key)) : false;
  useEffect(() => {
    if (view?.complete && stage === "deck") setStage("reading");
  }, [view?.complete, stage]);

  const onCard = (pos: Position, i: number) => {
    if (!open.has(pos.key)) {
      // Reveal in order: tapping any face-down card reveals the next one.
      revealNext();
      return;
    }
    setFocus(i);
    document.getElementById(`tr-c${i}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // --- follow-up and clarification ------------------------------------------------
  const sendAsk = async () => {
    if (!view || !ask.trim() || busy) return;
    const text = ask;
    setAsk("");
    setBusy(true);
    setView({ ...view, chat: [...view.chat, { from: "you", text, at: new Date().toISOString() }] });
    await act({ action: "ask", id: view.id, text });
    setBusy(false);
  };
  const saveTitle = async () => {
    if (!view) return;
    const r = await postJson("/api/play/tarot", { action: "rename", id: view.id, title });
    if (r.ok) setTitleSaved(true);
  };
  const reset = () => {
    setStage("welcome");
    setView(null);
    setQuestion("");
    setIntake(null);
    setAnswer("");
    setOpen(new Set());
    setFocus(null);
    setTitle("");
    setTitleSaved(false);
    setClarifyMode("");
    reqRead.current = null;
  };

  const Header = (
    <div className="tr-top">
      {stage !== "welcome" ? (
        <button type="button" className="tr-ghost" onClick={reset}>
          ← {u.back}
        </button>
      ) : (
        <span className="tr-eyebrow">✦ {u.room} ✦</span>
      )}
      <span className="tr-top-end">
        <Link className="tr-ghost" href="/wallet">
          ◈ {balance}
        </Link>
        <button type="button" className="tr-ghost" onClick={toggleMute} aria-label={muted ? u.unmute : u.mute}>
          {muted ? "🔇" : "🔊"}
        </button>
      </span>
    </div>
  );

  const Reader = ({ line, sub }: { line: string; sub?: string }) => (
    <div className="tr-reader">
      <span className="tr-portrait">{config.readerImage ? <img src={config.readerImage} alt="" /> : <span aria-hidden="true">☾</span>}</span>
      <div>
        <b>{config.readerName}</b>
        <p>{line}</p>
        {sub ? <small>{sub}</small> : null}
      </div>
    </div>
  );

  const left = view ? view.positions.length - view.picks.length : 0;

  return (
    <div className="tr" data-stage={stage}>
      <div className="tr-smoke" aria-hidden="true" />
      {Header}

      {stage === "welcome" ? (
        <section className="tr-welcome tr-fade">
          <Reader line={config.greeting} />
          <h2 className="tr-h2">{u.choose}</h2>
          <div className="tr-spreads">
            {SPREADS.map((s) => {
              const price = priceOf(s.id);
              const isDaily = s.id === "daily";
              return (
                <button key={s.id} type="button" className={`tr-spread${isDaily ? " tr-spread-daily" : ""}`} onClick={() => chooseSpread(s.id)} disabled={busy}>
                  <span className="tr-spread-emoji" aria-hidden="true">{s.emoji}</span>
                  <b>{L({ ar: s.ar, en: s.en })}</b>
                  <small>{L({ ar: s.blurbAr, en: s.blurbEn })}</small>
                  <span className="tr-price">{isDaily ? (config.dailyDone ? u.seenToday : u.free) : s.id === "custom" ? `1 · 3 · 5 · 10 — ${u.ping(config.prices.p1)}+` : `${u.cards(sizeOf(s.id))} · ${u.ping(price)}`}</span>
                </button>
              );
            })}
          </div>
          <Link className="tr-link" href="/tarot/history">
            {u.history} →
          </Link>
          <p className="tr-note">{u.disclaimer}</p>
        </section>
      ) : null}

      {stage === "consult" ? (
        <section className="tr-consult tr-fade">
          <Reader line={intake?.reflection || config.greeting} />
          <div className="tr-panel">
            <span className="tr-chip">
              {def.emoji} {L({ ar: def.ar, en: def.en })}
            </span>
            {spread === "three" ? (
              <div className="tr-options">
                {def.variants!.map((v) => (
                  <button key={v.key} type="button" className={variant === v.key ? "tr-on" : ""} onClick={() => setVariant(v.key)}>
                    {L(v)}
                  </button>
                ))}
              </div>
            ) : null}
            {spread === "custom" ? (
              <div className="tr-options">
                {[1, 3, 5, 10].map((n) => (
                  <button key={n} type="button" className={size === n ? "tr-on" : ""} onClick={() => setSize(n)}>
                    {u.cards(n)}
                    {intake && intake.size === n ? " ✦" : ""}
                  </button>
                ))}
              </div>
            ) : null}
            <label className="tr-label">
              {u.yourQuestion} {spread === "custom" ? null : <small>{u.optional}</small>}
              <textarea value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={600} rows={3} placeholder={u.questionHint} disabled={Boolean(intake)} />
            </label>
            {intake?.clarifyingQuestion ? (
              <div className="tr-clarq">
                <p>☾ {intake.clarifyingQuestion}</p>
                <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={600} rows={2} placeholder={u.clarifyHint} />
              </div>
            ) : null}
            {need != null ? (
              <p className="tr-warn">
                {u.needPing(need)} <Link href="/wallet">{u.getPing} →</Link>
              </p>
            ) : null}
            <button type="button" className="tr-gold" onClick={() => (intake ? start() : listen())} disabled={busy || (spread === "custom" && !question.trim())}>
              {busy ? (intake ? "…" : u.listening) : intake || !question.trim() ? u.startFor(priceOf(spread)) : u.next}
            </button>
          </div>
        </section>
      ) : null}

      {(stage === "deck" || stage === "reading") && view ? (
        <section className="tr-session">
          {view.question ? (
            <p className="tr-question">
              <small>{u.readingFor}</small>“{view.question}”
            </p>
          ) : null}

          <Table view={view} open={open} back={config.back} lang={locale} onCard={onCard} />

          {stage === "deck" ? (
            <div className="tr-deckzone tr-fade">
              <p className="tr-focus">{u.focus}</p>
              <div className="tr-actions">
                <button type="button" className="tr-ghost tr-btn" onClick={doShuffle} disabled={!view.canShuffle || busy}>
                  ⟲ {u.shuffle}
                </button>
                <button type="button" className="tr-ghost tr-btn" onClick={() => setCutting((c) => !c)} disabled={!view.canShuffle || busy}>
                  ✂ {u.cut}
                </button>
              </div>
              {cutting ? (
                <div className="tr-cut">
                  <small>{u.cutPick}</small>
                  <div>
                    {[1, 2].map((p) => (
                      <button key={p} type="button" onClick={() => doCut(p)} aria-label={`${u.cut} ${p}`}>
                        <span className="tr-pile" />
                        <span className="tr-pile tr-pile2" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <p className="tr-count">
                {u.pickN(left)} <small>· {u.locked}</small>
              </p>
              <DeckFan size={view.deckSize} taken={view.taken} back={config.back} onPick={doPick} shuffling={shuffling} disabled={busy} />
            </div>
          ) : null}

          {stage === "reading" ? (
            <div className="tr-reading tr-fade" ref={reading}>
              {!allOpen ? (
                <div className="tr-actions">
                  <button type="button" className="tr-gold" onClick={revealNext}>
                    ✦ {view.positions.length === 1 ? u.revealOne : u.reveal}
                  </button>
                  {view.positions.length > 1 ? (
                    <button type="button" className="tr-ghost tr-btn" onClick={revealAll}>
                      {u.revealAll}
                    </button>
                  ) : null}
                </div>
              ) : !view.reading ? (
                <div className="tr-studying">
                  <span className="tr-candle" aria-hidden="true" />
                  {u.studying}
                </div>
              ) : (
                <ReadingBody view={view} lang={locale} u={u} focus={focus} />
              )}

              {allOpen && view.reading ? (
                <>
                  {view.clarifiers.map((c, i) => (
                    <article key={i} className="tr-block tr-clar" id={`tr-x${i}`}>
                      <div className="tr-clar-card">
                        <FlipCard pick={c.pick} open back={config.back} lang={locale} />
                      </div>
                      <div>
                        <small className="tr-eyebrow">
                          {L(c.position)}
                          {c.aspect ? ` · ${c.aspect}` : ""}
                        </small>
                        <h3>
                          {L({ ar: c.pick.card.nameAr, en: c.pick.card.nameEn })} <span className="tr-orient">{c.pick.r ? u.reversed : u.upright}</span>
                        </h3>
                        {c.reading ? (
                          <>
                            {c.reading.symbolism ? <p className="tr-sym">{c.reading.symbolism}</p> : null}
                            {paras(c.reading.meaning)}
                            {c.reading.contribution ? <p className="tr-adds">{c.reading.contribution}</p> : null}
                          </>
                        ) : (
                          <p className="tr-note">{u.studying}</p>
                        )}
                      </div>
                    </article>
                  ))}

                  <section className="tr-block tr-chat">
                    <h3 className="tr-h3">☾ {u.ask}</h3>
                    {view.chat.map((m: ChatMsg, i) => (
                      <div key={i} className={`tr-msg tr-msg-${m.from}`}>
                        {paras(m.text)}
                        {m.offer && view.clarifiersLeft > 0 && !clarifyMode ? (
                          <button type="button" className="tr-ghost tr-btn" onClick={() => setClarifyMode("aspect")}>
                            ✦ {u.offer}
                          </button>
                        ) : null}
                      </div>
                    ))}
                    {busy && !clarifyMode ? <div className="tr-msg tr-msg-reader tr-typing">…</div> : null}
                    {view.followupsLeft > 0 ? (
                      <div className="tr-ask">
                        <textarea value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={500} rows={2} placeholder={u.askHint} onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), void sendAsk())} />
                        <button type="button" className="tr-gold" onClick={sendAsk} disabled={busy || !ask.trim()}>
                          {u.send}
                        </button>
                        <small className="tr-note">{u.left(view.followupsLeft)}</small>
                      </div>
                    ) : (
                      <p className="tr-note">{u.noMore}</p>
                    )}
                  </section>

                  {view.clarifiersLeft > 0 ? (
                    <section className="tr-block">
                      {clarifyMode === "" ? (
                        <button type="button" className="tr-ghost tr-btn" onClick={() => setClarifyMode("aspect")}>
                          ✦ {u.clarify} <small>({u.clarifyLeft(view.clarifiersLeft)})</small>
                        </button>
                      ) : clarifyMode === "aspect" ? (
                        <div className="tr-panel">
                          <p className="tr-note">{u.clarifyWhy}</p>
                          <label className="tr-label">
                            {u.clarifyAsk}
                            <input value={aspect} onChange={(e) => setAspect(e.target.value)} maxLength={300} />
                          </label>
                          <button type="button" className="tr-gold" onClick={() => setClarifyMode("pick")}>
                            {u.next}
                          </button>
                        </div>
                      ) : (
                        <>
                          <p className="tr-count">{u.clarifyPick}</p>
                          <DeckFan size={view.deckSize} taken={view.taken} back={config.back} onPick={doPick} shuffling={shuffling} disabled={busy} />
                        </>
                      )}
                    </section>
                  ) : null}

                  <section className="tr-block tr-save">
                    <label className="tr-label">
                      {u.title}
                      <span className="tr-row-inline">
                        <input value={title} onChange={(e) => (setTitle(e.target.value), setTitleSaved(false))} maxLength={80} />
                        <button type="button" className="tr-ghost tr-btn" onClick={saveTitle}>
                          {u.save}
                        </button>
                      </span>
                    </label>
                    <small className="tr-note">{titleSaved ? u.saved : u.saved.replace(" ✓", "")}</small>
                    <div className="tr-actions">
                      <button type="button" className="tr-gold" onClick={reset}>
                        ✦ {u.newReading}
                      </button>
                      <Link className="tr-ghost tr-btn" href="/tarot/history">
                        {u.history}
                      </Link>
                    </div>
                  </section>
                  <p className="tr-note">{u.disclaimer}</p>
                </>
              ) : null}
            </div>
          ) : null}
          {error ? <p className="tr-warn">{error}</p> : null}
        </section>
      ) : null}
    </div>
  );
}

function ReadingBody({ view, lang, u, focus }: { view: TarotView; lang: Lang; u: (typeof T)["ar"] | (typeof T)["en"]; focus: number | null }) {
  const r = view.reading!;
  const L = (o: { ar: string; en: string }) => (lang === "ar" ? o.ar : o.en);
  return (
    <>
      {r.fallback ? <p className="tr-note">{u.fallback}</p> : null}
      {r.opening ? <p className="tr-opening">{r.opening}</p> : null}
      {view.patterns.length ? (
        <div className="tr-patterns" aria-label={u.patterns}>
          {view.patterns.map((p) => (
            <span key={p.key}>{L(p)}</span>
          ))}
        </div>
      ) : null}
      {view.positions.map((pos, i) => {
        const pick = view.picks.find((p) => p.pos === pos.key)!;
        const c = r.cards.find((x) => x.n === i + 1);
        return (
          <article key={pos.key} id={`tr-c${i}`} className={`tr-block tr-cardread${focus === i ? " tr-focused" : ""}`}>
            <div className="tr-thumb">{pick.card.image ? <img src={pick.card.image} alt="" className={pick.r ? "tr-flip180" : ""} /> : <span>{pick.card.emoji}</span>}</div>
            <div>
              <small className="tr-eyebrow">
                {i + 1} · {L(pos)}
              </small>
              <h3>
                {L({ ar: pick.card.nameAr, en: pick.card.nameEn })} <span className="tr-orient">{pick.r ? u.reversed : u.upright}</span>
              </h3>
              <p className="tr-keys">{(pick.r ? pick.card.keywordsRev : pick.card.keywordsUp).join(" · ")}</p>
              {c?.symbolism ? (
                <p className="tr-sym">
                  <b>{u.symbolism}:</b> {c.symbolism}
                </p>
              ) : null}
              {c ? paras(c.meaning) : null}
              {c?.contribution ? <p className="tr-adds">✦ {c.contribution}</p> : null}
            </div>
          </article>
        );
      })}
      <section className="tr-block">
        <h3 className="tr-h3">{u.bigPicture}</h3>
        {paras(r.bigPicture)}
        {r.tensions ? (
          <p>
            <b>{u.tensions}:</b> {r.tensions}
          </p>
        ) : null}
        {r.strongest ? (
          <p>
            <b>{u.strongest}:</b> {r.strongest}
          </p>
        ) : null}
        {r.overlooked ? (
          <p>
            <b>{u.overlooked}:</b> {r.overlooked}
          </p>
        ) : null}
      </section>
      <section className="tr-block tr-guide">
        <h3 className="tr-h3">{u.guidance}</h3>
        {r.takeaway ? <p className="tr-takeaway">{r.takeaway}</p> : null}
        {paras(r.guidance)}
        {r.watch ? (
          <p>
            <b>{u.watch}:</b> {r.watch}
          </p>
        ) : null}
        {r.direction ? (
          <p>
            <b>{u.direction}:</b> {r.direction}
          </p>
        ) : null}
      </section>
      {r.closingQuestion ? <p className="tr-closing">“{r.closingQuestion}”</p> : null}
    </>
  );
}
