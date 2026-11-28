"use client";

// Daily Hot Seat chat: host avatar and bubbles, typing dots, conversational reply chips plus a text box,
// a progress bar, emoji reactions, and at the end the verdict (shareable picture card), real community results
// and an invite. Every answer goes to /api/play/hotseat, which runs the local show engine (no AI per message).

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import type { ShowView } from "@/lib/hotseat/store";
import { postJson } from "./post";
import { drawShareCard } from "./ShareImage";
import { trackShare } from "./ShareLink";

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
    challenge: "تحدّى صاحبك 🔥",
    challengeHint: "شاركه حكمك وسؤال اليوم… وشوف إذا بيطابقك.",
    copied: "انتسخ الرابط ✓",
    cardKicker: "🔥 تحدي الكرسي الساخن",
    myAnswer: (a: string) => `جوابي: ${a}`,
    samePct: (p: number) => `${p}% بس جاوبوا متلي`,
    firstOnes: "من أوائل اللي جاوبوا اليوم",
    canYou: "قدّك تطابقني؟",
    challengeText: (v: string) => `طلع حكمي بالكرسي الساخن: ${v} 🔥 جاوب نفس الأسئلة وشوف قدّيش منطابق!`,
    invited: "صاحبك تحدّاك! جاوب وبالآخر بتشوف قدّيش بتطابقوا 👀",
    stale: "هالتحدي كان لحلقة قبل، بس هاي حلقة اليوم 🔥",
    vsTitle: "إنت وصاحبك",
    vsScore: (a: number, b: number) => `${a} من ${b} نفس الجواب`,
    you2: "إنت",
    friend: "صاحبك",
    friendsTitle: "مين قبل تحدّيك",
    friendN: (n: number) => `صاحب ${n}`,
    noFriends: "لسا ما حدا لعب تحدّيك. شاركه!",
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
    challenge: "Challenge a friend 🔥",
    challengeHint: "Share your verdict and today's question… and see if they match you.",
    copied: "Link copied ✓",
    cardKicker: "🔥 Hot Seat challenge",
    myAnswer: (a: string) => `My answer: ${a}`,
    samePct: (p: number) => `Only ${p}% said the same`,
    firstOnes: "One of the first to answer today",
    canYou: "Can you match me?",
    challengeText: (v: string) => `My Hot Seat verdict: ${v} 🔥 Answer the same questions and see how well we match!`,
    invited: "Your friend challenged you! Answer, and at the end you'll see how well you match 👀",
    stale: "That challenge was for an earlier show — here's today's 🔥",
    vsTitle: "You vs your friend",
    vsScore: (a: number, b: number) => `${a} of ${b} answers the same`,
    you2: "You",
    friend: "Friend",
    friendsTitle: "Friends who took your challenge",
    friendN: (n: number) => `Friend ${n}`,
    noFriends: "Nobody has played your challenge yet. Share it!",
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

      {show.challenged && !done ? <p className="hm-card hs-invite">{u.invited}</p> : show.staleChallenge && !done ? <p className="hm-card hs-invite">{u.stale}</p> : null}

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
            <ChallengeButton show={show} locale={locale} />
          </div>

          {show.challenged?.match ? (
            <div className="hm-card hs-vs">
              <b className="hs-results-title">{u.vsTitle}</b>
              <p className="hs-vs-score">
                <b>{show.challenged.match.same}/{show.challenged.match.total}</b> {show.challenged.match.line}
              </p>
              {show.challenged.match.rows.map((r) => (
                <div key={r.question} className={`hs-vs-row${r.same ? " hs-vs-same" : ""}`}>
                  <small>{r.question}</small>
                  <span>
                    {u.you2}: <b>{r.mine}</b>
                  </span>
                  <span>
                    {u.friend}: <b>{r.theirs}</b> {r.same ? "✓" : "✗"}
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {show.friends.length ? (
            <div className="hm-card hs-vs">
              <b className="hs-results-title">{u.friendsTitle}</b>
              {show.friends.map((f, i) => (
                <div key={i} className="hs-vs-friend">
                  <span>{u.friendN(i + 1)}</span>
                  <span>
                    <b>{f.same}/{f.total}</b> · {f.line}
                  </span>
                </div>
              ))}
            </div>
          ) : null}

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

/** One button: draws the challenge picture (today's question, your answer, the crowd, your verdict) and shares it
 * with your challenge link, so friends who play see how well they match you. */
function ChallengeButton({ show, locale }: { show: ShowView; locale: "ar" | "en" }) {
  const u = UI[locale];
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const v = show.verdict;
  const f = show.facts;
  const go = async () => {
    if (!v) return;
    setBusy(true);
    try {
      const r = await postJson<{ code: string }>("/api/play/hotseat", { action: "challenge" });
      const url = `${window.location.origin}/hotseat${r.ok ? `?c=${r.data.code}` : ""}`;
      const text = `${u.challengeText(v.nameText)}\n${url}`;
      const lines = [f?.answer ? u.myAnswer(f.answer) : "", f?.samePct != null ? u.samePct(f.samePct) : u.firstOnes, "", `${v.emoji} ${v.nameText}`].filter((x, i) => x || i === 2);
      const blob = await drawShareCard(
        {
          kicker: u.cardKicker,
          emoji: v.emoji,
          title: f?.question || show.title,
          ...(f?.bars.length ? { bars: f.bars } : { body: lines.join("\n") }),
          accent: "#ff4b3e",
          footer: `${f?.bars.length ? `${v.emoji} ${v.nameText} · ` : ""}${u.canYou} · watchat`,
        },
        locale === "ar",
      );
      const file = blob ? new File([blob], "watchat-hot-seat.png", { type: "image/png" }) : null;
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text });
      } else if (navigator.share) {
        await navigator.share({ text, url });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
      trackShare("hotseat_challenge");
      void postJson("/api/play/hotseat", { action: "share", episode: show.episodeId });
    } catch {
      /* cancelled */
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="hs-challenge">
      <button type="button" className="hm-btn hs-challenge-btn" onClick={go} disabled={busy}>
        {busy ? "…" : copied ? u.copied : u.challenge}
      </button>
      <small className="hs-sub">{u.challengeHint}</small>
    </div>
  );
}
