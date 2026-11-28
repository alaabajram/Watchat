"use client";

// Admin preview: plays the draft episode on the same engine viewers use — tap replies, type free text (shows
// what the local classifier understood and how sure it is), switch language, restart, and see the verdict.

import { useMemo, useState } from "react";
import { classify } from "@/lib/hotseat/classify";
import { answer, newSession, open, type Reply, type SessionState } from "@/lib/hotseat/engine";
import type { Lang, Package } from "@/lib/hotseat/types";

export function HotSeatPreview({ pkg, langs }: { pkg: Package; langs: Lang[] }) {
  const [lang, setLang] = useState<Lang>(langs[0] ?? "ar");
  const [seed, setSeed] = useState(1);
  return <Player key={`${lang}-${seed}`} pkg={pkg} langs={langs} lang={lang} seed={seed} setLang={setLang} restart={() => setSeed((n) => n + 1)} />;
}

function Player({ pkg, langs, lang, seed, setLang, restart }: { pkg: Package; langs: Lang[]; lang: Lang; seed: number; setLang: (l: Lang) => void; restart: () => void }) {
  const start = useMemo(() => {
    const s = newSession(lang);
    const t = open(pkg, s, `preview-${seed}`);
    return { state: s, replies: t.replies };
  }, [pkg, lang, seed]);
  const [state, setState] = useState<SessionState>(start.state);
  const [replies, setReplies] = useState<Reply[]>(start.replies);
  const [text, setText] = useState("");
  const [lastClass, setLastClass] = useState<string | null>(null);

  const go = (input: { option: string } | { text: string }) => {
    const s: SessionState = JSON.parse(JSON.stringify(state));
    if ("text" in input && s.at !== "welcome") {
      const stage = pkg.stages.find((x) => x.id === s.at);
      const c = classify(input.text, { lang, extra: stage?.keywords });
      setLastClass(`${c.intent} · ${Math.round(c.confidence * 100)}% sure`);
    } else setLastClass(null);
    const t = answer(pkg, s, input, `preview-${seed}`);
    setState(s);
    setReplies(t.replies);
  };

  return (
    <div style={{ border: "1px solid var(--a-line, #ddd)", borderRadius: 14, padding: 12, background: "#0f0d14", color: "#f5f2f8", maxWidth: 460 }} dir={lang === "ar" ? "rtl" : "ltr"}>
      <div style={{ display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" }} dir="ltr">
        {langs.map((l) => (
          <button key={l} type="button" className={l === lang ? "" : "secondary"} onClick={() => setLang(l)} style={{ padding: "4px 10px" }}>
            {l === "ar" ? "العربية" : "English"}
          </button>
        ))}
        <button type="button" className="secondary" onClick={restart} style={{ padding: "4px 10px" }}>
          ↺ Restart (new variations)
        </button>
        <span style={{ fontSize: 12, color: "#a39cae", alignSelf: "center" }}>
          stage: {state.at} · scores: {JSON.stringify(state.scores)}
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 460, overflowY: "auto", padding: 4 }}>
        {state.history.map((m, i) => (
          <div
            key={i}
            style={{
              alignSelf: m.from === "host" ? "flex-start" : "flex-end",
              maxWidth: "85%",
              padding: "8px 12px",
              borderRadius: 14,
              whiteSpace: "pre-wrap",
              fontSize: 14,
              background: m.from === "host" ? "#1d1826" : "#ff4b3e",
              border: m.from === "host" ? "1px solid rgba(255,75,62,.35)" : "none",
            }}
          >
            {m.text}
          </div>
        ))}
      </div>
      {lastClass ? (
        <p style={{ fontSize: 12, color: "#3dffa0", margin: "6px 0" }} dir="ltr">
          Classifier: {lastClass}
        </p>
      ) : null}
      {state.at !== "done" ? (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "8px 0" }}>
            {replies.map((r) => (
              <button key={r.id} type="button" className="secondary" onClick={() => go({ option: r.id })} style={{ padding: "6px 10px" }}>
                {r.label}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) go({ text: text.trim() });
              setText("");
            }}
            style={{ display: "flex", gap: 6 }}
          >
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder={lang === "ar" ? "اكتب جواب حر…" : "Type a free-text answer…"} style={{ flex: 1 }} />
            <button type="submit">Send</button>
          </form>
        </>
      ) : (
        <p style={{ color: "#3dffa0", fontSize: 13 }} dir="ltr">
          Finished · verdict: {state.verdict}
        </p>
      )}
    </div>
  );
}
