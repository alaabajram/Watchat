// Today page parts that need no data loading of their own: the Tarot reading-room hero (animated GIF / video
// loop from Admin → Tarot reader) and the streak + alerts card.

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { AlertsOptIn } from "@/components/assistant/AlertsOptIn";
import { playCopy } from "@/lib/play/copy";
import { compact } from "@/lib/play/home";
import type { Today } from "@/lib/play/store";
import type { TarotSettings } from "@/lib/tarot/settings";

const U = {
  ar: {
    inRoom: (n: string) => `${n} قراءة اليوم`,
    live: "مباشر",
    free: "مجانية اليوم",
    freeCard: "ورقة مجانية",
    today: "اليوم",
    cards: "ورقة",
    inDeck: "في المجموعة",
    readings: "قراءة",
    todayLabel: "اليوم",
    streakTitle: (n: number) => (n <= 1 ? "ابدأ سلسلتك" : `${n} أيام ورا بعض`),
    alertsTitle: "تنبيهات الصباح",
  },
  en: {
    inRoom: (n: string) => `${n} readings today`,
    live: "Live",
    free: "Free today",
    freeCard: "Free card",
    today: "today",
    cards: "Cards",
    inDeck: "in the deck",
    readings: "Readings",
    todayLabel: "today",
    streakTitle: (n: number) => (n <= 1 ? "Start your streak" : `${n} days in a row`),
    alertsTitle: "Morning alerts",
  },
};

export type HeroProps = { locale: "ar" | "en"; settings: TarotSettings; hero: string | null; heroIsVideo: boolean; reader: string | null; readingsToday: number; dailyFree: boolean };

export function TarotHero({ locale, settings: s, hero, heroIsVideo, reader, readingsToday, dailyFree }: HeroProps) {
  const ar = locale === "ar";
  const u = U[locale];
  const L = (a: string, e: string) => (ar ? a || e : e || a);
  return (
        <Link href="/tarot" className="hm-card td-hero">
          <div className="td-hero-media">
            {hero ? (
              heroIsVideo ? (
                <video src={hero} autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
              ) : (
                <img src={hero} alt="" />
              )
            ) : (
              <span className="td-hero-art" aria-hidden="true">
                <i>✦</i>
                <i>✧</i>
                <i>✦</i>
                <b>🔮</b>
              </span>
            )}
            <span className="td-hero-shade" />
            <span className="td-live">● {L(s.heroKickerAr, s.heroKickerEn)}</span>
            {readingsToday ? <span className="td-room">👁 {u.inRoom(compact(readingsToday, locale))}</span> : null}
            <span className="td-reader">
              <span className="td-reader-pic">{reader ? <img src={reader} alt="" /> : <span aria-hidden="true">☾</span>}</span>
              <span>
                <b>{L(s.readerNameAr, s.readerNameEn)} ✦</b>
                <small>{L(s.readerTitleAr, s.readerTitleEn)}</small>
              </span>
            </span>
          </div>
          <div className="td-hero-body">
            <div className="td-hero-title">
              <h1>{L(s.heroTitleAr, s.heroTitleEn)}</h1>
              {dailyFree ? <span className="hm-pill">{u.free}</span> : null}
            </div>
            <p className="td-dim">{L(s.heroTextAr, s.heroTextEn)}</p>
            <div className="td-tiles td-tiles-3">
              <span className="td-tile">
                <b>{dailyFree ? 1 : 0}</b>
                <small>{u.freeCard} {u.today}</small>
              </span>
              <span className="td-tile">
                <b style={{ color: "var(--hm-green)" }}>78</b>
                <small>{u.cards} {u.inDeck}</small>
              </span>
              <span className="td-tile">
                <b style={{ color: "var(--hm-red)" }}>{compact(readingsToday, locale)}</b>
                <small>{u.readings} {u.todayLabel}</small>
              </span>
            </div>
            <span className="td-enter">{L(s.heroCtaAr, s.heroCtaEn)} {ar ? "◂" : "▸"}</span>
          </div>
        </Link>

  );
}

export function StreakCard({ locale, today }: { locale: "ar" | "en"; today: Today }) {
  const t = playCopy(locale);
  const u = U[locale];
  const dots = Array.from({ length: 7 }, (_, i) => i < Math.min(today.streak, 7));
  return (
        <section className="hm-card td-card">
          <div className="td-streak">
            <span className="td-flame" aria-hidden="true">🔥</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <b>{u.streakTitle(today.streak)}</b>
              <small className="td-dim">{today.streakPing ? t.streakEarned(today.streakPing) : today.next ? t.nextMilestone(today.next.left, today.next.ping) : t.streak(today.streak)}</small>
            </span>
            <span className="td-dots" aria-label={t.streak(today.streak)}>
              {dots.map((on, i) => (
                <i key={i} className={on ? "td-dot-on" : ""} />
              ))}
            </span>
          </div>
          <div id="alerts" className="td-alerts">
            <AlertsOptIn locale={locale} compact />
          </div>
        </section>
  );
}
