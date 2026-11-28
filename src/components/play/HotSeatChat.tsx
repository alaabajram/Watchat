"use client";

// Daily Hot Seat chat: host avatar and bubbles, typing dots, conversational reply chips plus a text box,
// a progress bar, emoji reactions, and at the end the verdict (shareable picture card), real community results
// and an invite. Every answer goes to /api/play/hotseat, which runs the local show engine (no AI per message).

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import type { ShowView } from "@/lib/hotseat/store";
import { postJson } from "./post";
import { ShareImageButton } from "./ShareImage";
import { ShareLink } from "./ShareLink";

const UI = {
  ar: {
    online: "متصلة الآن",
    type: "اكتب جوابك…",
    send: "أرسل",
    typing: "تكتب…",
    verdict: "حكمك بالكرسي الساخن",
    alone: "إنت مش لحالك… أو يمكن لحالك؟",
    agree: "معك بنفس الجواب",
    disagree: "عكسك",
    unsure: "لسا محتارين 😂",
    voters: (n: number) => `من ${n} شخص جاوبوا`,
    popular: "الجواب الأشهر",
    controversial: "السؤال اللي قسم الناس",
    invite: "تحدّى صاحبك",
    inviteText: "جرّب الكرسي الساخن اليوم على واتشات 🔥 وشوف شو بيطلعلك!",
    slow: "شوي شوي 😅",
    failed: "صار خطأ، جرّب مرة تانية.",
    you: "إنت",
    firstVoter: "إنت أول واحد جاوب اليوم! ارجع بعدين تشوف رأي الناس.",
  },
  en: {
    online: "Online",
    type: "Type your answer…",
    send: "Send",
    typing: "typing…",
    verdict: "Your Hot Seat verdict",
    alone: "You're not alone… or are you?",
    agree: "agree with you",
    disagree: "disagree",
    unsure: "are still confused 😂",
    voters: (n: number) => `out of ${n} people who answered`,
    popular: "Most popular answer",
    controversial: "Most controversial question",
    invite: "Challenge a friend",
    inviteText: "Take today's Hot Seat on Watchat 🔥 and see what you get!",
    slow: "Easy there 😅",
    failed: "Something went wrong. Try again.",
    you: "You",
    firstVoter: "You're one of the first to answer today! Come back later to see what everyone thinks.",
  },
};

const REACTIONS = ["😂", "🔥", "😮", "👏", "💔"];

export function HotSeatChat({ initial, locale }: { initial: ShowView; locale: "ar" | "en" }) {
  const u = UI[locale];
  const [show, setShow] = useState(initial);
  const [shown, setShown] = useState(initial.history.length);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reacts, setReacts] = useState<Record<number, string>>({});
  const [picker, setPicker] = useState<number | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [shown, typing, show.done]);

  // Reveal new host messages one by one with typing dots.
  useEffect(() => {
    if (shown >= show.history.length) return;
    const next = show.history[shown];
    if (next.from === "user") {
      setShown((n) => n + 1);
      return;
    }
    setTyping(true);
    const delay = Math.min(1600, 450 + next.text.length * 14);
    const t = setTimeout(() => {
      setTyping(false);
      setShown((n) => n + 1);
    }, delay);
    return () => clearTimeout(t);
  }, [shown, show.history]);

  const revealing = shown < show.history.length;

  const send = async (body: { option: string } | { text: string }, label: string) => {
    if (busy || revealing) return;
    const prev = show;
    const prevShown = shown;
    setBusy(true);
    setError("");
    // Show the viewer's own message straight away.
    setShow((s) => ({ ...s, history: [...s.history, { from: "user", text: label, at: Date.now() }], replies: [] }));
    setShown((n) => n + 1);
    const r = await postJson<ShowView>("/api/play/hotseat", body);
    setBusy(false);
    if (!r.ok) {
      setError(r.status === 429 ? u.slow : u.failed);
      setShow(prev);
      setShown(prevShown);
      if (r.status === 401) window.location.reload();
      return;
    }
    setShow(r.data);
  };

  const done = show.done && !revealing;
  const v = show.verdict;
  const res = show.results;

  return (
    <div className="hs">
      <header className="hs-head">
        <span className="hs-avatar-wrap">
          <span className="hs-avatar">{show.hostImage ? <img src={show.hostImage} alt="" /> : <span aria-hidden="true">🔥</span>}</span>
          <span className="hs-dot" aria-hidden="true" />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <b>{show.hostName}</b>
          <small className={typing ? "hs-status hs-status-typing" : "hs-status"}>{typing ? u.typing : u.online}</small>
        </span>
      </header>
      <div className="hs-progress" role="progressbar" aria-valuenow={Math.round(show.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${Math.round((done ? 1 : show.progress) * 100)}%` }} />
      </div>

      <div className="hs-chat" aria-live="polite">
        {show.history.slice(0, shown).map((m, i) =>
          m.from === "host" ? (
            <div key={i} className="hs-row">
              {show.history[i - 1]?.from !== "host" ? <span className="hs-mini">{show.hostImage ? <img src={show.hostImage} alt="" /> : "🔥"}</span> : <span className="hs-mini hs-mini-gap" />}
              <button type="button" className="hs-bubble hs-host" onClick={() => setPicker(picker === i ? null : i)}>
                {m.text}
                {reacts[i] ? <span className="hs-react">{reacts[i]}</span> : null}
              </button>
              {picker === i ? (
                <span className="hs-picker">
                  {REACTIONS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => {
                        setReacts((r) => ({ ...r, [i]: e }));
                        setPicker(null);
                      }}
                    >
                      {e}
                    </button>
                  ))}
                </span>
              ) : null}
            </div>
          ) : (
            <div key={i} className="hs-row hs-row-me">
              <span className="hs-bubble hs-me">{m.text}</span>
            </div>
          ),
        )}
        {typing ? (
          <div className="hs-row">
            <span className="hs-mini">{show.hostImage ? <img src={show.hostImage} alt="" /> : "🔥"}</span>
            <span className="hs-bubble hs-host hs-typing" aria-label={u.typing}>
              <i />
              <i />
              <i />
            </span>
          </div>
        ) : null}
        <div ref={end} />
      </div>

      {done && v ? (
        <section className="hs-end pl-pop">
          <div className="hm-card hs-verdict">
            <span className="hs-verdict-emoji" aria-hidden="true">{v.emoji}</span>
            <small>{u.verdict}</small>
            <b>{v.nameText}</b>
            <p>{v.descText}</p>
            <div className="hm-row-between" style={{ justifyContent: "center" }}>
              <span onClick={() => void postJson("/api/play/hotseat", { action: "share", episode: show.episodeId })}>
                <ShareImageButton locale={locale} file="watchat-hot-seat" card={{ kicker: `🔥 ${u.verdict}`, emoji: v.emoji, title: v.nameText, body: `${v.descText}\n\n${v.shareText}`, accent: "#ff4b3e", footer: `watchat · ${show.title}` }} />
              </span>
              <span onClick={() => void postJson("/api/play/hotseat", { action: "share", episode: show.episodeId })}>
                <ShareLink path="/hotseat" locale={locale} text={v.shareText || u.inviteText} />
              </span>
            </div>
          </div>

          <div className="hm-card hs-results">
            <b className="hs-results-title">{u.alone}</b>
            {res && res.total > 1 ? (
              <>
                {[
                  { label: u.agree, pct: res.agree, cls: "" },
                  { label: u.disagree, pct: res.disagree, cls: " hs-bar-red" },
                  { label: u.unsure, pct: res.unsure, cls: " hs-bar-grey" },
                ].map((b) => (
                  <div key={b.label} className="hs-bar">
                    <span className={`hs-fill${b.cls}`} style={{ width: `${b.pct}%` }} />
                    <span>
                      <b>{b.pct}%</b> {b.label}
                    </span>
                  </div>
                ))}
                <small className="hs-sub">{u.voters(res.total)}</small>
                {res.popular ? (
                  <p className="hs-fact">
                    <small>{u.popular}</small>
                    {res.popular.answer} · {res.popular.pct}%
                  </p>
                ) : null}
                {res.controversial ? (
                  <p className="hs-fact">
                    <small>{u.controversial}</small>
                    {res.controversial.question}
                    <br />
                    <span className="hs-sub">{res.controversial.split}</span>
                  </p>
                ) : null}
                {res.questions.map((q) => (
                  <div key={q.stageId} className="hs-q">
                    <small>{q.question}</small>
                    {q.rows.map((r) => (
                      <div key={r.id} className={`hs-bar hs-bar-sm${r.mine ? " hs-mine" : ""}`}>
                        <span className="hs-fill" style={{ width: `${r.pct}%` }} />
                        <span>
                          <b>{r.pct}%</b> {r.label}
                          {r.mine ? ` · ${u.you}` : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </>
            ) : (
              <p className="hs-sub">{u.firstVoter}</p>
            )}
          </div>
          <ShareLink path="/hotseat" locale={locale} text={u.inviteText} />
        </section>
      ) : null}

      {!done ? (
        <div className="hs-input">
          {show.replies.length && !revealing && !busy ? (
            <div className="hs-chips">
              {show.replies.map((r) => (
                <button key={r.id} type="button" onClick={() => send({ option: r.id }, r.label)}>
                  {r.label}
                </button>
              ))}
            </div>
          ) : null}
          {error ? <p className="pl-muted" role="alert">{error}</p> : null}
          <form
            className="pl-composer"
            onSubmit={(e) => {
              e.preventDefault();
              const t = text.trim();
              if (!t) return;
              setText("");
              void send({ text: t }, t);
            }}
          >
            <textarea rows={1} value={text} maxLength={500} placeholder={u.type} aria-label={u.type} onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              disabled={revealing || busy}
            />
            <button type="submit" className="pl-send" disabled={!text.trim() || revealing || busy} aria-label={u.send}>
              {locale === "ar" ? "↩" : "↪"}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
