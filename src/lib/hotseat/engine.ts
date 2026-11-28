// The Show Runner (pure): runs one viewer's Hot Seat conversation from the published package — no AI.
// It tracks the stage, maps a tapped reply or typed text to a reaction, picks a variation this viewer hasn't
// seen, follows the branches to the verdict and adds up the verdict points.

import { classify, MIN_CONFIDENCE, reactionFor, type Intent } from "./classify";
import { pickLang, type Lang, type Package, type ReactionKey, type Stage, type T, type Verdict } from "./types";

export type Msg = { from: "host" | "user"; text: string; at: number };
export type Reply = { id: string; label: string };
export type SessionState = {
  v: 1;
  lang: Lang;
  /** "welcome", a stage id, or "done". */
  at: string;
  step: number;
  scores: Record<string, number>;
  /** Poll answers: stage id → option id. */
  picks: Record<string, string>;
  /** The viewer's own answer per stage (option id, or "text:<reaction>"), for the results screen. */
  answers: Record<string, string>;
  used: string[];
  history: Msg[];
  strikes: number;
  free: number;
  intents: { stage: string; intent: Intent; confidence: number; typed: boolean }[];
  verdict: string | null;
  startedAt: number;
  finishedAt: number | null;
};
export type Turn = { messages: string[]; replies: Reply[]; done: boolean; progress: number; verdict: Verdict | null };
/** A tapped quick reply, or typed text (optionally with an intent from the live-AI fallback, when the label turns it on). */
export type Input = { option: string } | { text: string; ai?: { intent: ReactionKey; confidence: number } };

/** Generic lines used when the episode has none for a case (both languages). */
export const BUILTIN: Record<"lowConfidence" | "question" | "inappropriate" | "refuse" | "verdictIntro" | "closing", T[]> = {
  lowConfidence: [
    { ar: "مممم، فهمت عليك نص نص 😅 خلّينا نكمل وبنشوف.", en: "Hmm, I half get you 😅 Let's keep going and see." },
    { ar: "جواب غريب… بس عجبني. يلا للسؤال الجاي!", en: "Unusual answer… I kind of like it. On to the next one!" },
    { ar: "سجّلتها عندي 📝 بس ما رح أحكم الحين.", en: "Noted 📝 I'm not judging… yet." },
  ],
  question: [{ ar: "أنا اللي بسأل هون 😏 بس حلو السؤال، بجاوبك بالآخر.", en: "I'm the one asking the questions here 😏 Nice try though." }],
  inappropriate: [{ ar: "خلّينا نحافظ على الذوق 😇 جرّب تجاوب بطريقة ثانية.", en: "Let's keep it classy 😇 Try answering another way." }],
  refuse: [{ ar: "تمام، بحسبها «بدون تعليق» 😏 بس ما رح تهرب من الجاي.", en: "Fine, I'll take that as a “no comment” 😏 You won't dodge the next one." }],
  verdictIntro: [{ ar: "طيب… جمعت كل إجاباتك، وهذا حكمي:", en: "Alright… I've added up everything you said. Here's my verdict:" }],
  closing: [{ ar: "كانت حلقة ممتعة! ارجع بكرة، أوعدك السؤال بيكون أخطر 🔥", en: "Well, that was interesting. Come back tomorrow — I promise I'll ask something even more dangerous. 🔥" }],
};

/** Deterministic pick so a refresh shows the same line, preferring variations this viewer hasn't seen. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function choose<X>(list: X[], key: string, state: SessionState, seed: string): { item: X; index: number } | null {
  if (!list.length) return null;
  const fresh = list.map((x, i) => ({ x, i })).filter(({ i }) => !state.used.includes(`${key}#${i}`));
  const pool = fresh.length ? fresh : list.map((x, i) => ({ x, i }));
  const pick = pool[hash(`${seed}:${key}:${state.step}`) % pool.length];
  state.used.push(`${key}#${pick.i}`);
  if (state.used.length > 200) state.used.splice(0, state.used.length - 200);
  return { item: pick.x, index: pick.i };
}

const stageById = (pkg: Package, id: string) => pkg.stages.find((s) => s.id === id) ?? null;
const repliesFor = (stage: Stage, lang: Lang): Reply[] => stage.options.map((o) => ({ id: o.id, label: pickLang(o.label, lang) }));

/** Longest number of answers from the welcome to the verdict (for the progress bar). */
export function pathLength(pkg: Package): number {
  const memo = new Map<string, number>();
  const depth = (id: string, seen: Set<string>): number => {
    if (id === "verdict" || !id) return 0;
    if (memo.has(id)) return memo.get(id)!;
    const s = stageById(pkg, id);
    if (!s || seen.has(id)) return 0;
    seen.add(id);
    const nexts = new Set([s.next, ...Object.values(s.reactions).flatMap((rs) => (rs ?? []).map((r) => r.next ?? s.next))]);
    const d = 1 + Math.max(0, ...[...nexts].map((n) => depth(n, seen)));
    seen.delete(id);
    memo.set(id, d);
    return d;
  };
  return 1 + depth(pkg.stages[0]?.id ?? "verdict", new Set());
}

export function newSession(lang: Lang, now = Date.now()): SessionState {
  return { v: 1, lang, at: "welcome", step: 0, scores: {}, picks: {}, answers: {}, used: [], history: [], strikes: 0, free: 0, intents: [], verdict: null, startedAt: now, finishedAt: null };
}

function say(state: SessionState, texts: string[], now: number) {
  for (const t of texts) if (t) state.history.push({ from: "host", text: t, at: now });
}

function line(list: T[], fallback: T[], key: string, state: SessionState, seed: string): string {
  const c = choose(list.length ? list : fallback, key, state, seed);
  return c ? pickLang(c.item, state.lang) : "";
}

/** The host's first messages. */
export function open(pkg: Package, state: SessionState, seed: string, now = Date.now()): Turn {
  const text = line(pkg.opening, [{ ar: "أهلاً بالكرسي الساخن! 🔥 جاهز؟", en: "Welcome to the Hot Seat! 🔥 Ready?" }], "opening", state, seed);
  say(state, [text], now);
  return turn(pkg, state, [text], [
    { id: "go", label: pickLang(pkg.ready.go, state.lang) || (state.lang === "ar" ? "يلا!" : "Let's go!") },
    { id: "unsure", label: pickLang(pkg.ready.unsure, state.lang) || (state.lang === "ar" ? "مش متأكد 😂" : "I'm not sure about this 😂") },
  ]);
}

function turn(pkg: Package, state: SessionState, messages: string[], replies: Reply[]): Turn {
  const total = pathLength(pkg);
  const progress = state.at === "done" ? 1 : Math.min(0.95, state.step / Math.max(total, 1));
  return { messages, replies, done: state.at === "done", progress, verdict: state.verdict ? (pkg.verdicts.find((v) => v.id === state.verdict) ?? null) : null };
}

export function computeVerdict(pkg: Package, scores: Record<string, number>): Verdict | null {
  if (!pkg.verdicts.length) return null;
  let best = pkg.verdicts[0];
  let bestScore = scores[best.id] ?? 0;
  for (const v of pkg.verdicts.slice(1)) {
    const n = scores[v.id] ?? 0;
    if (n > bestScore) {
      best = v;
      bestScore = n;
    }
  }
  return best;
}

function addPoints(state: SessionState, points: Record<string, number> | undefined) {
  for (const [k, n] of Object.entries(points ?? {})) state.scores[k] = (state.scores[k] ?? 0) + n;
}

/** One viewer answer → the host's next messages. */
export function answer(pkg: Package, state: SessionState, input: Input, seed: string, now = Date.now()): Turn {
  if (state.at === "done") return turn(pkg, state, [], []);
  const userText =
    "option" in input
      ? state.at === "welcome"
        ? input.option === "unsure"
          ? pickLang(pkg.ready.unsure, state.lang)
          : pickLang(pkg.ready.go, state.lang)
        : pickLang(stageById(pkg, state.at)?.options.find((o) => o.id === input.option)?.label, state.lang)
      : input.text.trim().slice(0, 500);
  if (userText) state.history.push({ from: "user", text: userText, at: now });
  if (!("option" in input)) state.free += 1;

  // Welcome → first question.
  if (state.at === "welcome") {
    const first = pkg.stages[0];
    const unsure = "option" in input && input.option === "unsure";
    const react = line(unsure ? pkg.readyReactions.unsure : pkg.readyReactions.go, [], unsure ? "ready-unsure" : "ready-go", state, seed);
    if (!first) return finish(pkg, state, [react], seed, now);
    state.at = first.id;
    state.step += 1;
    const ask = line(first.ask, [], `ask:${first.id}`, state, seed);
    say(state, [react, ask], now);
    return turn(pkg, state, [react, ask].filter(Boolean), repliesFor(first, state.lang));
  }

  const stage = stageById(pkg, state.at);
  if (!stage) return finish(pkg, state, [], seed, now);

  // Work out the reaction.
  let key: ReactionKey;
  let prefix = "";
  let points: Record<string, number> | undefined;
  if ("option" in input) {
    const opt = stage.options.find((o) => o.id === input.option);
    if (!opt) return turn(pkg, state, [], repliesFor(stage, state.lang));
    key = opt.intent;
    points = opt.points;
    if (stage.poll) state.picks[stage.id] = opt.id;
    state.answers[stage.id] = opt.id;
    state.intents.push({ stage: stage.id, intent: key, confidence: 1, typed: false });
  } else {
    const local = classify(input.text, { lang: state.lang, extra: stage.keywords });
    const c = local.confidence < MIN_CONFIDENCE && local.intent !== "inappropriate" && input.ai ? { ...local, intent: input.ai.intent as Intent, confidence: input.ai.confidence } : local;
    state.intents.push({ stage: stage.id, intent: c.intent, confidence: c.confidence, typed: true });
    if (c.intent === "inappropriate") {
      state.strikes += 1;
      const warn = line(pkg.fallbacks.inappropriate, BUILTIN.inappropriate, "inappropriate", state, seed);
      if (state.strikes < 2) {
        say(state, [warn], now);
        return turn(pkg, state, [warn], repliesFor(stage, state.lang));
      }
      key = "refuse";
      prefix = warn;
    } else if (c.confidence < MIN_CONFIDENCE) {
      key = "unexpected";
    } else {
      key = reactionFor(c.intent);
      if (c.intent === "question") prefix = line(pkg.fallbacks.question, BUILTIN.question, "question", state, seed);
    }
    // A typed answer that matches a quick reply's meaning counts like that reply (poll + points).
    const match = stage.options.find((o) => o.intent === key);
    points = match?.points;
    if (match && stage.poll) state.picks[stage.id] = match.id;
    state.answers[stage.id] = match ? match.id : `text:${key}`;
  }
  addPoints(state, points);

  // Pick a reaction for that key; fall back to "unexpected", then the episode's / built-in generic lines.
  const list = stage.reactions[key]?.length ? stage.reactions[key]! : (stage.reactions.unexpected ?? []);
  const picked = choose(list, `r:${stage.id}:${stage.reactions[key]?.length ? key : "unexpected"}`, state, seed);
  let reactionText = picked ? pickLang(picked.item.text, state.lang) : "";
  if (!reactionText) {
    const generic = key === "refuse" ? pkg.fallbacks.refuse : pkg.fallbacks.lowConfidence;
    reactionText = line(generic, key === "refuse" ? BUILTIN.refuse : BUILTIN.lowConfidence, `fb:${key}`, state, seed);
  }
  const next = picked?.item.next && (picked.item.next === "verdict" || stageById(pkg, picked.item.next)) ? picked.item.next : stage.next;
  const lines = [prefix, reactionText].filter(Boolean);

  // Guard against loops: never more steps than stages + 1.
  const nextStage = next === "verdict" || state.step > pkg.stages.length ? null : stageById(pkg, next);
  if (!nextStage) return finish(pkg, state, lines, seed, now);
  state.at = nextStage.id;
  state.step += 1;
  const ask = line(nextStage.ask, [], `ask:${nextStage.id}`, state, seed);
  say(state, [...lines, ask], now);
  return turn(pkg, state, [...lines, ask].filter(Boolean), repliesFor(nextStage, state.lang));
}

function finish(pkg: Package, state: SessionState, lines: string[], seed: string, now: number): Turn {
  const v = computeVerdict(pkg, state.scores);
  state.verdict = v?.id ?? null;
  state.at = "done";
  state.finishedAt = now;
  const intro = line(pkg.verdictIntro, BUILTIN.verdictIntro, "verdict-intro", state, seed);
  const verdictLines = v ? [`${v.emoji} ${pickLang(v.name, state.lang)} — ${pickLang(v.description, state.lang)}`, pickLang(v.commentary, state.lang)] : [];
  const closing = line(pkg.closing, BUILTIN.closing, "closing", state, seed);
  const all = [...lines, intro, ...verdictLines, closing].filter(Boolean);
  say(state, all, now);
  return turn(pkg, state, all, []);
}

/** Rebuild what the screen shows for a saved session (resume). */
export function current(pkg: Package, state: SessionState): { replies: Reply[]; done: boolean; progress: number; verdict: Verdict | null } {
  if (state.at === "done") return turn(pkg, state, [], []);
  if (state.at === "welcome") {
    return turn(pkg, state, [], [
      { id: "go", label: pickLang(pkg.ready.go, state.lang) || (state.lang === "ar" ? "يلا!" : "Let's go!") },
      { id: "unsure", label: pickLang(pkg.ready.unsure, state.lang) || (state.lang === "ar" ? "مش متأكد 😂" : "I'm not sure about this 😂") },
    ]);
  }
  const s = stageById(pkg, state.at);
  return turn(pkg, state, [], s ? repliesFor(s, state.lang) : []);
}

/** Read a saved session safely (anything odd starts fresh). */
export function readState(raw: unknown, lang: Lang): SessionState {
  const o = (raw && typeof raw === "object" ? raw : null) as SessionState | null;
  if (!o || o.v !== 1 || !Array.isArray(o.history) || typeof o.at !== "string") return newSession(lang);
  return { ...newSession(o.lang ?? lang), ...o };
}
