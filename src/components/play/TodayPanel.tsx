"use client";

// Today (neon look): the card of the day (draw it, flip it for the other meaning, share it as a picture), the
// daily spark poll (one tap, see the split) and the horoscope for the viewer's sign. Entertainment and reflection
// only — the line at the bottom says so.

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState } from "react";
import { DAILY_QUESTIONS, SIGNS, signDates, type Sign } from "@/lib/daily/daily";
import { cardById, cardMeaning } from "@/lib/daily/tarot";
import { playCopy } from "@/lib/play/copy";
import type { Today } from "@/lib/play/store";
import { postJson } from "./post";
import { ShareImageButton } from "./ShareImage";
import { ShareLink } from "./ShareLink";

const ROMAN = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI"];
const ELEMENT: Record<string, { ar: string; en: string; color: string }> = {
  fire: { ar: "نار", en: "Fire", color: "#ff6b3d" },
  earth: { ar: "تراب", en: "Earth", color: "#c9a45c" },
  air: { ar: "هواء", en: "Air", color: "#7fd3ff" },
  water: { ar: "ماء", en: "Water", color: "#4f8cff" },
};
const elementOf = (sign: Sign) => ["fire", "earth", "air", "water"][SIGNS.findIndex((s) => s.key === sign) % 4];

const U = {
  ar: {
    divination: "قراءة اليوم",
    cardOfDay: "ورقة اليوم",
    resets: "تتجدد كل يوم",
    draw: "اسحب ورقتك",
    shareCard: "شارك الورقة",
    flipRev: "اقلبها للمعنى المعكوس",
    flipUp: "ارجع للمعنى المعتدل",
    reversedNow: "المعنى المعكوس",
    spark: "سؤال اليوم // تصويت",
    votes: (n: number) => (n === 1 ? "صوت واحد" : `${n} صوت`),
    tapToVote: "اختر جوابك وشوف رأي الناس:",
    phase: "طاقة اليوم",
    alignment: "حركة النجوم اليوم",
    element: "العنصر",
    share: "شارك",
    rooms: "الغرف",
  },
  en: {
    divination: "Daily divination",
    cardOfDay: "Card of the day",
    resets: "New card every day",
    draw: "Draw your card",
    shareCard: "Share card",
    flipRev: "Flip for reverse meaning",
    flipUp: "Back to upright meaning",
    reversedNow: "Reversed meaning",
    spark: "Daily spark // poll",
    votes: (n: number) => (n === 1 ? "1 vote" : `${n} votes`),
    tapToVote: "Tap an answer and see what everyone said:",
    phase: "Today's phase",
    alignment: "Celestial alignment today",
    element: "Element",
    share: "Share",
    rooms: "Rooms",
  },
};

export function TodayPanel({ initial, locale, cardImage, backImage = null }: { initial: Today; locale: "ar" | "en"; cardImage: string | null; backImage?: string | null }) {
  const t = playCopy(locale);
  const u = U[locale];
  const ar = locale === "ar";
  const [today, setToday] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [pickingSign, setPickingSign] = useState(false);
  const [flipped, setFlipped] = useState(false);

  const act = async (body: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    const r = await postJson<{ today: Today }>("/api/play/today", body);
    setBusy(false);
    if (r.ok) setToday(r.data.today);
  };

  const card = cardById(today.card.card);
  const reversed = today.card.reversed !== flipped;
  const meaning = cardMeaning(card, reversed, locale);
  const q = DAILY_QUESTIONS[today.question.index];
  const qPct = (i: number) => today.question.results?.rows.find((r) => r.id === String(i))?.pct ?? 0;
  const top = today.question.results ? q.options.map((_, i) => qPct(i)).reduce((a, b, i, all) => (b > all[a] ? i : a), 0) : -1;
  const sign = today.sign ? SIGNS.find((s) => s.key === today.sign)! : null;
  const el = sign ? ELEMENT[elementOf(sign.key)] : null;

  return (
    <>
      {/* Card of the day */}
      <section className="hm-card hm-card-red td-card" aria-label={t.cardOfDay}>
        <div className="hm-row-between">
          <span className="hm-pill hm-pill-red">● {u.divination}</span>
          <small className="td-dim">{u.resets}</small>
        </div>
        <h2 className="hm-h2" style={{ marginTop: 6 }}>{u.cardOfDay}</h2>

        <button type="button" className={`td-tarot${today.card.drawn ? " td-open" : ""}${reversed ? " td-rev" : ""}`} onClick={() => !today.card.drawn && act({ action: "draw" })} aria-label={u.draw} disabled={today.card.drawn || busy}>
          <span className="td-tarot-inner">
            <span className={`td-face td-back${backImage ? " td-back-img" : ""}`} aria-hidden="true">
              {backImage ? <img src={backImage} alt="" /> : null}
            </span>
            <span className="td-face td-front">
              <span className="td-front-art">
                {cardImage ? (
                  <img src={cardImage} alt={ar ? card.nameAr : card.nameEn} />
                ) : (
                  <span className="td-plate">
                    <small>{ROMAN[card.id]}</small>
                    <b aria-hidden="true">{card.emoji}</b>
                    <span>{ar ? card.nameAr : card.nameEn}</span>
                  </span>
                )}
              </span>
            </span>
          </span>
          <span className="td-mythic">★ {ar ? "أركانا كبرى" : "Major arcana"} {ROMAN[card.id]}</span>
        </button>

        {today.card.drawn ? (
          <div className="td-meaning pl-pop">
            <p className="td-word">
              {(ar ? card.wordAr : card.wordEn).toUpperCase()} {reversed ? <span>// {u.reversedNow}</span> : null}
            </p>
            <h3>“{ar ? card.nameAr : card.nameEn}”</h3>
            <p className="td-quote">{meaning}</p>
            <div className="td-two">
              <ShareLink path="/today" locale={locale} event="card_share" text={ar ? `ورقتي اليوم: ${card.nameAr} ${card.emoji} — كلمتي «${card.wordAr}». وش ورقتك؟` : `My card today: ${card.nameEn} ${card.emoji} — my word is “${card.wordEn}”. What's yours?`} />
              <ShareImageButton locale={locale} file="watchat-card" event="card_share_image" card={{ kicker: t.cardOfDay, emoji: card.emoji, title: `${ar ? card.nameAr : card.nameEn} · ${ar ? card.wordAr : card.wordEn}`, body: meaning, accent: "#f5c242", footer: `watchat · ${t.disclaimer}` }} />
            </div>
            <button type="button" className="td-flip" onClick={() => setFlipped((f) => !f)}>
              {flipped ? u.flipUp : u.flipRev} ⟲
            </button>
          </div>
        ) : (
          <button type="button" className="td-flip" onClick={() => act({ action: "draw" })} disabled={busy}>
            ✦ {u.draw}
          </button>
        )}
      </section>

      {/* Daily spark poll */}
      <section className="hm-card td-card" aria-label={t.dailyQuestion}>
        <div className="hm-row-between">
          <span className="hm-kicker">{u.spark}</span>
          {today.question.results ? <span className="td-chip">{u.votes(today.question.results.total)}</span> : null}
        </div>
        <h2 className="td-q">{ar ? q.ar : q.en}</h2>
        {!today.question.results ? <p className="td-dim">{u.tapToVote}</p> : null}
        <div className="td-opts">
          {q.options.map((o, i) => {
            const mine = today.question.answer === i;
            return (
              <button key={i} type="button" className={`td-opt${mine ? " td-mine" : ""}`} disabled={today.question.answer !== null || busy} onClick={() => act({ action: "question", pick: i })}>
                {today.question.results ? <span className="td-bar" style={{ width: `${qPct(i)}%` }} aria-hidden="true" /> : null}
                <span className="td-letter">{String.fromCharCode(65 + i)}</span>
                <span className="td-label">{ar ? o.ar : o.en}</span>
                {today.question.results ? (
                  <span className="td-pct">
                    {qPct(i)}%{i === top ? " ★" : ""}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {today.question.results ? (
          <div className="td-row-end">
            <ShareImageButton locale={locale} file="watchat-question" event="question_share_image" card={{ kicker: t.dailyQuestion, title: ar ? q.ar : q.en, accent: "#31e5a0", bars: q.options.map((o, i) => ({ label: ar ? o.ar : o.en, pct: qPct(i), mine: today.question.answer === i })), footer: `watchat · ${t.tagline}` }} />
          </div>
        ) : null}
      </section>

      {/* Horoscope */}
      <section className="hm-card td-card td-horo" aria-label={t.horoscopeTitle}>
        {sign && today.horoscope && el && !pickingSign ? (
          <>
            <div className="td-sign-head">
              <span className="td-sign-icon" style={{ ["--el" as string]: el.color }} aria-hidden="true">{sign.symbol}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b className="td-sign-name">
                  {(ar ? sign.ar : sign.en).toUpperCase()} {(ar ? today.horoscope.moodAr : today.horoscope.moodEn) ? <span className="td-chip td-chip-gold">{ar ? today.horoscope.moodAr : today.horoscope.moodEn}</span> : null}
                </b>
                <small className="td-dim">{u.alignment}</small>
              </span>
              <button type="button" className="td-change" onClick={() => setPickingSign(true)}>
                {t.changeSign} ⟲
              </button>
            </div>
            <p className="td-quote td-quote-box">“{ar ? today.horoscope.ar : today.horoscope.en}”</p>
            <div className="td-tiles">
              <span className="td-tile">
                <small>{t.lucky}</small>
                <b>{today.horoscope.luckyNumber}</b>
              </span>
              <span className="td-tile">
                <small>{u.element}</small>
                <b style={{ color: el.color }}>{ar ? el.ar : el.en}</b>
              </span>
              <span className="td-tile td-tile-btn">
                <ShareLink path="/horoscope" locale={locale} event="horoscope_share" text={ar ? `برجي ${sign.ar} ${sign.symbol} اليوم: ${today.horoscope.ar}` : `${sign.en} ${sign.symbol} today: ${today.horoscope.en}`} />
              </span>
              <Link href="/rooms" className="td-tile td-tile-red">
                <b>{u.rooms} {ar ? "◂" : "▸"}</b>
              </Link>
            </div>
          </>
        ) : (
          <>
            <h2 className="hm-h2">✨ {t.pickSign}</h2>
            <p className="td-dim">{t.pickSignHint}</p>
            <div className="td-signs">
              {SIGNS.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className="td-signbtn"
                  aria-pressed={today.sign === s.key}
                  title={signDates(s.key as Sign, locale)}
                  disabled={busy}
                  onClick={async () => {
                    await act({ action: "sign", sign: s.key });
                    setPickingSign(false);
                  }}
                >
                  <b aria-hidden="true">{s.symbol}</b>
                  {ar ? s.ar : s.en}
                </button>
              ))}
            </div>
          </>
        )}
        <p className="td-disclaimer">{t.disclaimer}</p>
      </section>
    </>
  );
}
