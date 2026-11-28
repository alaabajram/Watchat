// The Show Creator's instructions (pure): the tools and prompts Claude uses to write a host's character bible,
// an episode outline and each question's response library. Generation is split into small calls (outline,
// then one call per question) so each finishes quickly and a failed step resumes instead of starting over.

import { cleanStage, REACTION_KEYS, type Lang, type Package } from "./types";

export type EpisodeSettings = {
  language: "ar" | "en" | "both";
  audience: string;
  tone: string;
  stages: number;
  minutes: number;
  variations: number;
};

export const DEFAULT_SETTINGS: EpisodeSettings = { language: "both", audience: "Adults 18–40 in the Gulf and the wider Arab world", tone: "Playful, cheeky, warm, a little provocative", stages: 4, minutes: 4, variations: 3 };

export function cleanSettings(raw: unknown): EpisodeSettings {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const n = (k: string, lo: number, hi: number, d: number) => {
    const v = Math.round(Number(o[k]));
    return Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : d;
  };
  const s = (k: string, d: string, max = 300) => (typeof o[k] === "string" && (o[k] as string).trim() ? (o[k] as string).trim().slice(0, max) : d);
  return {
    language: o.language === "ar" || o.language === "en" ? o.language : "both",
    audience: s("audience", DEFAULT_SETTINGS.audience),
    tone: s("tone", DEFAULT_SETTINGS.tone),
    stages: n("stages", 3, 6, DEFAULT_SETTINGS.stages),
    minutes: n("minutes", 2, 15, DEFAULT_SETTINGS.minutes),
    variations: n("variations", 1, 5, DEFAULT_SETTINGS.variations),
  };
}

const TXT = { type: "object", properties: { ar: { type: "string" }, en: { type: "string" } }, required: ["ar", "en"], additionalProperties: false };
const TXTS = { type: "array", items: TXT };
const STR_LIST = { type: "array", items: { type: "string" } };
const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });

// ---------------------------------------------------------------------------
// A. Host character bible
// ---------------------------------------------------------------------------

export const HOST_TOOL = {
  name: "save_character_bible",
  description: "Save the host's complete character bible.",
  input_schema: obj({
    name: TXT,
    age: { type: "integer" },
    background: { type: "string" },
    traits: STR_LIST,
    humour: { type: "string" },
    tone: { type: "string" },
    vocabulary: STR_LIST,
    languageRules: { type: "string" },
    culturalReferences: STR_LIST,
    expressions: STR_LIST,
    behaviours: STR_LIST,
    likes: STR_LIST,
    dislikes: STR_LIST,
    reactions: obj({ agree: { type: "string" }, disagree: { type: "string" }, unsure: { type: "string" }, joke: { type: "string" }, emotional: { type: "string" } }),
    provocation: { type: "string" },
    neverSay: STR_LIST,
    examples: STR_LIST,
  }),
};

export function hostPrompt(synopsis: string, name: string, language: string): string {
  return [
    "You are the head writer of Watchat Daily Hot Seat, a chat-based entertainment show hosted by a fictional AI personality.",
    "Turn the synopsis into a complete, production-ready character bible the writers will follow every day. Keep it consistent, specific and usable.",
    `Host name: ${name}. Show language: ${language === "both" ? "Arabic and English (Arabic first)" : language === "ar" ? "Arabic" : "English"}.`,
    "Rules for the character: entertaining, witty, provocative but kind; challenges opinions without insulting the user; never sexual, hateful, political or religious; never gives medical, legal or financial advice; always an AI character (never claims to be a real person).",
    "neverSay: list concrete things the host must never say. examples: 6 short example lines in the host's voice (mix Arabic and English if both).",
    `Synopsis:\n<<<${synopsis}>>>`,
    "Answer only by calling save_character_bible.",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// B + D + E. Episode outline: monologue, questions, branches, verdicts
// ---------------------------------------------------------------------------

const OPTION = obj({ id: { type: "string" }, label: TXT, intent: { type: "string", enum: [...REACTION_KEYS] }, points: { type: "array", items: obj({ verdict: { type: "string" }, points: { type: "integer" } }) } });
const STAGE = obj({ id: { type: "string" }, kind: { type: "string", enum: ["question", "twist"] }, ask: TXTS, options: { type: "array", items: OPTION }, poll: { type: "boolean" }, next: { type: "string" } });
const VERDICT = obj({ id: { type: "string" }, emoji: { type: "string" }, name: TXT, description: TXT, commentary: TXT, share: TXT });

export const OUTLINE_TOOL = {
  name: "save_episode_outline",
  description: "Save the episode outline: opening, questions with quick replies and branches, verdicts, closing.",
  input_schema: obj({
    title: TXT,
    topic: TXT,
    description: TXT,
    opening: TXTS,
    ready: obj({ go: TXT, unsure: TXT }),
    readyReactions: obj({ go: TXTS, unsure: TXTS }),
    stages: { type: "array", items: STAGE },
    verdicts: { type: "array", items: VERDICT },
    verdictIntro: TXTS,
    closing: TXTS,
    fallbacks: obj({ lowConfidence: TXTS, question: TXTS, inappropriate: TXTS, refuse: TXTS, offTopic: TXTS }),
  }),
};

const langLine = (l: EpisodeSettings["language"]) =>
  l === "both"
    ? "Write every text in BOTH Arabic (natural, conversational, the host's dialect) and English. Arabic is not a translation of the English: both must sound native."
    : l === "ar"
      ? "Write every text in Arabic (natural, conversational, the host's dialect). Leave every English field as an empty string."
      : "Write every text in English. Leave every Arabic field as an empty string.";

export function outlinePrompt(o: { hostName: string; bible: unknown; synopsis: string; settings: EpisodeSettings; day: string; direction: string; avoid: string[] }): string {
  const s = o.settings;
  return [
    `You write tomorrow's episode of Watchat Daily Hot Seat for ${o.day}. The host is ${o.hostName}, a fictional AI character. Stay exactly in their voice.`,
    `Character bible (follow it):\n${JSON.stringify(o.bible ?? { synopsis: o.synopsis }).slice(0, 6000)}`,
    `Audience: ${s.audience}. Tone: ${s.tone}. Length: about ${s.minutes} minutes, ${s.stages} questions in the longest path.`,
    o.direction ? `Topic direction from the team: ${o.direction}` : "Pick a fresh, relatable, slightly provocative topic. Mix themes across days: humour, social behaviour, work, friendship, money, family, lifestyle, dilemmas, controversial opinions — not always relationships.",
    o.avoid.length ? `Recent topics (don't repeat):\n- ${o.avoid.slice(0, 20).join("\n- ")}` : "",
    "Structure:",
    "- opening: 2 variations of a short welcoming monologue ending with 'Ready?'. ready.go / ready.unsure are the two button labels; readyReactions react to each (2 variations).",
    `- stages: ${s.stages}–${s.stages + 2} stages. stages[0] is the central provocative question. Then follow-up stages for the different sides (e.g. one for people who said no, one for yes, one for 'it depends'), then exactly one stage with kind "twist" (the hot-seat challenge: a new scenario that puts the user on the spot, 3 options A/B/C). Then "verdict".`,
    "- Branching: each stage has a default next (a stage id or \"verdict\"). The response library you'll write next can send some answers to a different stage. Every path must move forward and meet again at the twist; no loops. Ids: short lowercase like main, yes, no, dep, twist.",
    "- options: 2–4 short quick replies per stage (under 7 words), each with the reaction intent it represents (agree/disagree/conditional/unsure/…) and points toward verdicts (1–3).",
    "- poll: true for questions worth showing in the community results.",
    `- verdicts: 4–6 playful archetypes (e.g. "The Ice Queen – no second chances"), each reachable through points. share is a short social line like "I got The Human Therapist 🛋️ on the Hot Seat. What did you get?". Entertaining, never a psychological assessment.`,
    "- verdictIntro, closing: 1–2 variations each; closing teases tomorrow.",
    "- fallbacks: generic but in-character lines for answers the app can't understand (lowConfidence, 4), questions to the host (2), inappropriate answers (2, polite), refusing to answer (2), offTopic (3): teasing lines that pull the viewer back when they type something that doesn't answer (\"yalla\", \"haha\", random words) — the app adds the question after them, so don't repeat it.",
    "Keep every message short like a chat bubble (1–3 sentences). Emojis welcome but not in every line.",
    "Never: sexual content, hate, politics, religion, real private people, self-harm, medical/legal/financial advice, insults about groups.",
    langLine(s.language),
    "Answer only by calling save_episode_outline.",
  ]
    .filter(Boolean)
    .join("\n");
}

// ---------------------------------------------------------------------------
// C. One question's response library
// ---------------------------------------------------------------------------

const REACTION = obj({ text: TXT, next: { type: "string" } });
export const REACTIONS_TOOL = {
  name: "save_response_library",
  description: "Save the host's reactions and the typed-answer keywords for one question.",
  input_schema: obj({
    reactions: obj(Object.fromEntries(REACTION_KEYS.map((k) => [k, { type: "array", items: REACTION }]))),
    keywords: obj(Object.fromEntries(REACTION_KEYS.map((k) => [k, STR_LIST]))),
  }),
};

export function reactionsPrompt(o: { hostName: string; bible: unknown; settings: EpisodeSettings; pkg: Package; stageId: string }): string {
  const stage = o.pkg.stages.find((s) => s.id === o.stageId)!;
  const map = o.pkg.stages.map((s) => `${s.id} (${s.kind}) → default next: ${s.next}`).join("\n");
  return [
    `You write the response library for one question of Watchat Daily Hot Seat. Host: ${o.hostName}, a fictional AI character. Stay exactly in their voice.`,
    `Character bible:\n${JSON.stringify(o.bible ?? {}).slice(0, 4000)}`,
    `Episode: ${o.pkg.title.en || o.pkg.title.ar} — ${o.pkg.topic.en || o.pkg.topic.ar}`,
    `Stages and their default next step:\n${map}`,
    `This question (${stage.id}, ${stage.kind}): ${JSON.stringify({ ask: stage.ask, options: stage.options.map((op) => ({ label: op.label, intent: op.intent })) })}`,
    `For every reaction key write ${o.settings.variations} different variations (never the same joke twice): agree, disagree, conditional, unsure, funny, emotional, unexpected (an answer that fits none — stay safe and generic but in character, never pretend you understood specifics), changed_mind, refuse.`,
    "Each reaction: react to what the user said (1–2 short sentences, witty, can tease, challenge or disagree), and NEVER repeat the next question (the app shows it right after). next: leave \"\" to use the default, or a stage id / \"verdict\" to branch (only forward, never back to this or an earlier stage).",
    "keywords: words and short phrases (Arabic and English, lowercase, including dialect) a user might type that clearly mean each key for THIS question — e.g. names of the options' choices. 3–10 per key; [] when none.",
    "Never: sexual content, hate, politics, religion, real private people, self-harm, medical/legal/financial advice.",
    langLine(o.settings.language),
    "Answer only by calling save_response_library.",
  ].join("\n");
}

/** What's still to generate for a draft, in order. */
export function nextStep(pkg: Package | null): { kind: "outline" } | { kind: "reactions"; stageId: string } | null {
  if (!pkg || !pkg.stages.length || !pkg.verdicts.length) return { kind: "outline" };
  const missing = pkg.stages.find((s) => !Object.values(s.reactions).some((rs) => rs && rs.length));
  return missing ? { kind: "reactions", stageId: missing.id } : null;
}

export const langsOf = (l: EpisodeSettings["language"]): Lang[] => (l === "ar" ? ["ar"] : l === "en" ? ["en"] : ["ar", "en"]);

/** Cost of a generation in US dollars from list prices per million tokens (input, output), checked Nov 2026:
 *  Sonnet 5.5 $2 / $10, Opus 5.5 $4 / $20. Haiku 5.5 not verified. Your Anthropic bill is the source of truth. */
const RATES: Record<string, [number, number]> = { "claude-haiku-5-5": [1, 5], "claude-sonnet-5-5": [2, 10], "claude-opus-5-5": [4, 20] };
export function costEstimate(model: string, input: number, output: number): number {
  const [i, o] = RATES[model] ?? RATES["claude-sonnet-5-5"];
  return (input * i + output * o) / 1_000_000;
}

/** Put one question's generated library into the draft (and keep only forward branches). */
export function mergeReactions(pkg: Package, stageId: string, raw: unknown): Package {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const order = pkg.stages.map((s) => s.id);
  const at = order.indexOf(stageId);
  return {
    ...pkg,
    stages: pkg.stages.map((s, i) => {
      if (s.id !== stageId) return s;
      const cleaned = cleanStage({ ...s, reactions: o.reactions, keywords: o.keywords }, i);
      // Branches may only move forward (later stage or the verdict).
      for (const k of REACTION_KEYS) {
        cleaned.reactions[k] = (cleaned.reactions[k] ?? []).map((r) => (r.next && r.next !== "verdict" && order.indexOf(r.next) <= at ? { text: r.text } : r));
        if (!cleaned.reactions[k]!.length) delete cleaned.reactions[k];
      }
      return cleaned;
    }),
  };
}
