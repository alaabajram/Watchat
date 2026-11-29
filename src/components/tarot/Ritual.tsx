"use client";

// The 30-second ritual before a reading: a breathing circle (in 4 s · hold 2 s · out 4 s, three times), one guiding
// line per breath, the day's music (Admin → Tarot reader → Meditation ritual music; `trackOfDay`) or the built-in
// drone, then it hands over to the free daily card. Music must start inside the tap, so the room calls
// `startRitualMusic` from its click handler and passes the stop function in.

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { ambient, isMuted } from "./sound";

type Lang = "ar" | "en";

export const RITUAL_MS = 30_000;
const BREATH_MS = 10_000;

const T = {
  ar: {
    skip: "تخطَّ",
    phases: ["شهيق…", "احبس…", "زفير ببطء…"],
    lines: ["أغمض عينيك للحظة، ودع ضجيج اليوم يهدأ.", "استحضر سؤالك… واحمله في قلبك.", "حين تفتح عينيك، تكون ورقتك بانتظارك."],
    ready: "ورقتك بانتظارك",
    readyText: "سؤالك حاضر والطاقة هادئة. اسحب ورقة اليوم الآن.",
    draw: "اسحب ورقة اليوم",
    begin: "ابدأ قراءة",
    again: "تأمل مرة أخرى",
    close: "إغلاق",
    track: "موسيقى اليوم",
  },
  en: {
    skip: "Skip",
    phases: ["Breathe in…", "Hold…", "Breathe out slowly…"],
    lines: ["Close your eyes for a moment and let the noise of the day settle.", "Hold your question in mind… carry it gently.", "When you open your eyes, your card will be waiting."],
    ready: "Your card is waiting",
    readyText: "Your question is with you and the energy is calm. Draw today's card now.",
    draw: "Draw today's card",
    begin: "Begin a reading",
    again: "Breathe again",
    close: "Close",
    track: "Today's music",
  },
};

/** Starts the ritual's sound inside the tap (browsers only allow sound from a tap). Returns a fade-out stop. */
export function startRitualMusic(url: string | null): () => void {
  if (isMuted()) return () => undefined;
  if (!url) {
    ambient(true);
    return () => void ambient(false);
  }
  const a = new Audio(url);
  a.loop = true;
  a.volume = 0;
  void a.play().catch(() => ambient(true));
  const fade = (to: number, ms: number, then?: () => void) => {
    const from = a.volume;
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step);
      else then?.();
    };
    requestAnimationFrame(step);
  };
  fade(0.6, 2500);
  return () => {
    ambient(false);
    fade(0, 1200, () => {
      a.pause();
      a.src = "";
    });
  };
}

export function Ritual({ lang, media, isVideo, trackName, dailyDone, onDraw, onClose, onAgain }: { lang: Lang; media: string | null; isVideo: boolean; trackName: string | null; dailyDone: boolean; onDraw: () => void; onClose: () => void; onAgain: () => void }) {
  const u = T[lang];
  const [ms, setMs] = useState(0);
  const t0 = useRef(0);
  useEffect(() => {
    t0.current = performance.now();
    const id = setInterval(() => setMs(Math.min(RITUAL_MS, performance.now() - t0.current)), 100);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  const done = ms >= RITUAL_MS;
  const inBreath = ms % BREATH_MS;
  const phase = inBreath < 4000 ? 0 : inBreath < 6000 ? 1 : 2;
  const breath = Math.min(2, Math.floor(ms / BREATH_MS));
  const left = Math.max(0, Math.ceil((RITUAL_MS - ms) / 1000));
  const R = 118;
  const C = 2 * Math.PI * R;

  return (
    <div className={`trr${done ? " trr-done" : ""}`} role="dialog" aria-modal="true" aria-label={u.ready}>
      <div className="trr-bg" aria-hidden="true">
        {media ? isVideo ? <video src={media} autoPlay muted loop playsInline /> : <img src={media} alt="" /> : null}
      </div>
      <div className="trr-top">
        {trackName ? (
          <span className="trr-track">
            ♪ <small>{u.track}:</small> {trackName}
          </span>
        ) : (
          <span />
        )}
        {done ? null : (
          <button type="button" className="trr-skip" onClick={() => ((t0.current = performance.now() - RITUAL_MS), setMs(RITUAL_MS))}>
            {u.skip} ⏭
          </button>
        )}
      </div>

      <div className="trr-center">
        <div className="trr-orb-wrap">
          <svg className="trr-ring" viewBox="0 0 260 260" aria-hidden="true">
            <circle cx="130" cy="130" r={R} className="trr-ring-bg" />
            <circle cx="130" cy="130" r={R} className="trr-ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - ms / RITUAL_MS)} />
          </svg>
          <div className={`trr-orb${done ? "" : " trr-breathing"}`} aria-hidden="true" />
          <div className="trr-orb-text" aria-live="polite">
            {done ? <span className="trr-star">✦</span> : <b>{u.phases[phase]}</b>}
            {done ? null : <small dir="ltr">{left}s</small>}
          </div>
        </div>
        {done ? (
          <div className="trr-end">
            <h2>{u.ready}</h2>
            <p>{u.readyText}</p>
            <button type="button" className="trr-cta" onClick={onDraw}>
              ✦ {dailyDone ? u.begin : u.draw}
            </button>
            <div className="trr-links">
              <button type="button" onClick={onAgain}>
                ↺ {u.again}
              </button>
              <button type="button" onClick={onClose}>
                {u.close}
              </button>
            </div>
          </div>
        ) : (
          <p className="trr-line" key={breath}>
            {u.lines[breath]}
          </p>
        )}
      </div>
    </div>
  );
}
