// Daily Hot Seat — the episode package Claude creates and Watchat runs (pure types and cleaning).
// One package powers every viewer's conversation; nothing here calls an AI.

export type Lang = "ar" | "en";
/** Text in one or both languages (the episode's language setting says which are required). */
export type T = { ar?: string; en?: string };

/** What the host reacts to. Typed answers are classified into these locally; quick replies carry one. */
export const REACTION_KEYS = ["agree", "disagree", "conditional", "unsure", "funny", "emotional", "unexpected", "changed_mind", "refuse"] as const;
export type ReactionKey = (typeof REACTION_KEYS)[number];
export const isReactionKey = (v: unknown): v is ReactionKey => typeof v === "string" && (REACTION_KEYS as readonly string[]).includes(v);

export type Option = { id: string; label: T; intent: ReactionKey; points: Record<string, number> };
export type Reaction = { text: T; next?: string };
export type Stage = {
  id: string;
  kind: "question" | "twist";
  /** Variations of the host's question for this stage. */
  ask: T[];
  options: Option[];
  /** Count this question in the community results. */
  poll: boolean;
  /** Where every answer goes unless its reaction says otherwise: another stage id or "verdict". */
  next: string;
  reactions: Partial<Record<ReactionKey, Reaction[]>>;
  /** Extra local keywords for this question (help the classifier with typed answers). */
  keywords: Partial<Record<ReactionKey, string[]>>;
};
export type Verdict = { id: string; emoji: string; name: T; description: T; commentary: T; share: T };
/** offTopic: the host pulls a viewer back to the question when a typed answer doesn't answer it (optional; built-in lines otherwise). */
export type Fallbacks = { lowConfidence: T[]; question: T[]; inappropriate: T[]; refuse: T[]; offTopic?: T[] };
export type Package = {
  title: T;
  topic: T;
  description: T;
  opening: T[];
  ready: { go: T; unsure: T };
  readyReactions: { go: T[]; unsure: T[] };
  stages: Stage[];
  verdicts: Verdict[];
  verdictIntro: T[];
  closing: T[];
  fallbacks: Fallbacks;
};

const MAX = 700;
const s = (v: unknown, n = MAX) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export function cleanT(v: unknown, n = MAX): T {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const out: T = {};
  const ar = s(o.ar, n);
  const en = s(o.en, n);
  if (ar) out.ar = ar;
  if (en) out.en = en;
  return out;
}
const tList = (v: unknown, max = 8, n = MAX) => (Array.isArray(v) ? v.map((x) => cleanT(x, n)).filter((t) => t.ar || t.en).slice(0, max) : []);
const id = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32) : "");

function cleanPoints(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (Array.isArray(v)) {
    // Tool form: [{verdict, points}]
    for (const p of v) {
      const o = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
      const k = id(o.verdict);
      const n = Math.round(Number(o.points));
      if (k && Number.isFinite(n) && n !== 0) out[k] = Math.max(-10, Math.min(10, n));
    }
    return out;
  }
  for (const [k, n] of Object.entries((v && typeof v === "object" ? v : {}) as Record<string, unknown>)) {
    const key = id(k);
    const num = Math.round(Number(n));
    if (key && Number.isFinite(num) && num !== 0) out[key] = Math.max(-10, Math.min(10, num));
  }
  return out;
}

function cleanReactions(v: unknown): Partial<Record<ReactionKey, Reaction[]>> {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const out: Partial<Record<ReactionKey, Reaction[]>> = {};
  for (const k of REACTION_KEYS) {
    const list = Array.isArray(o[k]) ? (o[k] as unknown[]) : [];
    const rs = list
      .map((r) => (r && typeof r === "object" ? (r as Record<string, unknown>) : {}))
      .map((r) => {
        const next = id(r.next);
        return { text: cleanT(r.text), ...(next ? { next } : {}) };
      })
      .filter((r) => r.text.ar || r.text.en)
      .slice(0, 6);
    if (rs.length) out[k] = rs;
  }
  return out;
}

function cleanKeywords(v: unknown): Partial<Record<ReactionKey, string[]>> {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const out: Partial<Record<ReactionKey, string[]>> = {};
  for (const k of REACTION_KEYS) {
    const list = Array.isArray(o[k]) ? (o[k] as unknown[]).map((x) => s(x, 40)).filter(Boolean).slice(0, 30) : [];
    if (list.length) out[k] = list;
  }
  return out;
}

export function cleanStage(v: unknown, i = 0): Stage {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const options = (Array.isArray(o.options) ? o.options : [])
    .map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}))
    .map((x, n) => ({ id: id(x.id) || `o${n + 1}`, label: cleanT(x.label, 80), intent: isReactionKey(x.intent) ? x.intent : "unexpected", points: cleanPoints(x.points) }))
    .filter((x) => x.label.ar || x.label.en)
    .slice(0, 4);
  return {
    id: id(o.id) || `s${i + 1}`,
    kind: o.kind === "twist" ? "twist" : "question",
    ask: tList(o.ask, 4),
    options,
    poll: o.poll !== false,
    next: id(o.next) || "verdict",
    reactions: cleanReactions(o.reactions),
    keywords: cleanKeywords(o.keywords),
  };
}

export function cleanPackage(v: unknown): Package {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const ready = (o.ready && typeof o.ready === "object" ? o.ready : {}) as Record<string, unknown>;
  const rr = (o.readyReactions && typeof o.readyReactions === "object" ? o.readyReactions : {}) as Record<string, unknown>;
  const fb = (o.fallbacks && typeof o.fallbacks === "object" ? o.fallbacks : {}) as Record<string, unknown>;
  return {
    title: cleanT(o.title, 120),
    topic: cleanT(o.topic, 200),
    description: cleanT(o.description, 400),
    opening: tList(o.opening, 4),
    ready: { go: cleanT(ready.go, 40), unsure: cleanT(ready.unsure, 40) },
    readyReactions: { go: tList(rr.go, 4), unsure: tList(rr.unsure, 4) },
    stages: (Array.isArray(o.stages) ? o.stages : []).slice(0, 8).map(cleanStage),
    verdicts: (Array.isArray(o.verdicts) ? o.verdicts : [])
      .map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}))
      .map((x, n) => ({
        id: id(x.id) || `v${n + 1}`,
        emoji: s(x.emoji, 8) || "🔥",
        name: cleanT(x.name, 60),
        description: cleanT(x.description, 300),
        commentary: cleanT(x.commentary, 400),
        share: cleanT(x.share, 200),
      }))
      .slice(0, 8),
    verdictIntro: tList(o.verdictIntro, 4),
    closing: tList(o.closing, 4),
    fallbacks: { lowConfidence: tList(fb.lowConfidence, 8), question: tList(fb.question, 6), inappropriate: tList(fb.inappropriate, 6), refuse: tList(fb.refuse, 6), ...(tList(fb.offTopic, 6).length ? { offTopic: tList(fb.offTopic, 6) } : {}) },
  };
}

/** The text in the viewer's language, else the other one. */
export const pickLang = (t: T | undefined, lang: Lang) => (t ? (lang === "ar" ? t.ar || t.en : t.en || t.ar) || "" : "");
