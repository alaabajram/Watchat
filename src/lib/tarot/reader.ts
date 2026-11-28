// The AI Tarot reader (pure): the persona, what the AI is given (the actual drawn cards as structured input) and the
// structured answers it must return. The AI never chooses cards: every card name, orientation and position shown to
// the viewer comes from the locked draw; from the AI we only take text, matched back to positions by number.

import type { TarotCard } from "./cards";
import type { Category, Lang, Pattern, Position } from "./engine";

export type ReaderPersona = { nameAr: string; nameEn: string; styleNote: string };
export const DEFAULT_READER: ReaderPersona = { nameAr: "نور", nameEn: "Noor", styleNote: "" };

/** One card as the reader receives it. */
export type DrawnCard = { n: number; position: Position; card: TarotCard; reversed: boolean };

/** What the reader returns for a reading (all text, in the viewer's language). */
export type CardReading = { n: number; symbolism: string; meaning: string; contribution: string };
export type Interpretation = {
  opening: string;
  cards: CardReading[];
  bigPicture: string;
  tensions: string;
  strongest: string;
  overlooked: string;
  takeaway: string;
  guidance: string;
  watch: string;
  direction: string;
  closingQuestion: string;
  /** True when the AI was unavailable and the text was built from the knowledge base. */
  fallback?: boolean;
};

const LANG_RULE = (lang: Lang) =>
  lang === "ar"
    ? "Write everything in clear, warm Arabic (modern standard with a gentle Gulf-friendly tone). Card names may be given in Arabic."
    : "Write everything in natural, elegant English.";

export function readerSystem(persona: ReaderPersona, lang: Lang): string {
  const name = lang === "ar" ? persona.nameAr || persona.nameEn : persona.nameEn || persona.nameAr;
  return [
    `You are ${name}, an experienced Tarot reader giving a private, one-to-one consultation inside the Watchat app.`,
    "Voice: calm, confident, articulate, intuitive; empathetic without over-comforting; a little mysterious but never theatrical. You sound like a skilled human practitioner, not a chatbot.",
    "Method: (1) understand what the person is really asking and seeking (clarity, reassurance, direction, reflection or a decision) without assuming facts they did not give; (2) read each card in its position, orientation and the question's context, using its traditional symbolism; (3) read the cards together — repeated suits and numbers, Major Arcana weight, court cards, tensions and cards that reinforce each other, the first and last card; (4) build one coherent story that answers the actual question and explains why it emerges from the spread.",
    "The cards were drawn by the person from a shuffled 78-card deck and are fixed: never change, add or rename cards, never ask to redraw, and never suggest drawing until the answer changes.",
    "Reversed cards are energy that is blocked, internal, delayed or excessive — not automatically negative. Give challenging readings honestly when the cards call for them.",
    "Never claim certainty about the future, never claim to know another person's private thoughts (read the 'other side' symbolically), never present Tarot as medical, legal or financial fact, never tell someone they are cursed or in danger, never use fear or urgency, and never push them to buy more readings. For health, legal, money or safety matters, gently say a professional is the right person for decisions.",
    "Avoid clichés, generic motivational quotes, filler and repeated disclaimers. Use the person's own words where helpful. Be specific to these cards.",
    persona.styleNote ? `House style: ${persona.styleNote.slice(0, 400)}` : "",
    LANG_RULE(lang),
  ]
    .filter(Boolean)
    .join("\n");
}

const cardBrief = (d: DrawnCard) => ({
  number: d.n,
  position: d.position.en,
  position_means: d.position.about,
  card: d.card.nameEn,
  orientation: d.reversed ? "reversed" : "upright",
  symbols: d.card.symbols,
  meaning: d.reversed ? d.card.reversed : d.card.upright,
  keywords: d.reversed ? d.card.keywordsRev : d.card.keywordsUp,
  love: d.card.love,
  career: d.card.career,
  money: d.card.money,
  self: d.card.self,
  hidden_side: d.card.shadow,
  advice: d.card.advice,
  associations: d.card.associations,
});

/** The structured input for a reading: the question, the spread and the exact cards drawn. */
export function readingInput(o: { question: string; category: Category; spreadName: string; cards: DrawnCard[]; patterns: Pattern[]; clarifier?: string }): string {
  return JSON.stringify(
    {
      question: o.question || "(no specific question — a general reading)",
      extra_context: o.clarifier || undefined,
      category: o.category,
      spread: o.spreadName,
      cards: o.cards.map(cardBrief),
      patterns: o.patterns.map((p) => p.en),
    },
    null,
    1,
  );
}

const S = (description: string) => ({ type: "string", description });

export const READING_TOOL = {
  name: "give_reading",
  description: "Deliver the Tarot reading for exactly the cards provided.",
  input_schema: {
    type: "object",
    properties: {
      opening: S("2–3 sentences: the central energy of the whole reading."),
      cards: {
        type: "array",
        description: "One entry per card provided, using its number.",
        items: {
          type: "object",
          properties: {
            number: { type: "integer", description: "The card's number as given in the input." },
            symbolism: S("1–2 sentences: the traditional imagery that matters here."),
            meaning: S("2–4 sentences: what this card means in this position, for this question and orientation."),
            contribution: S("1 sentence: what this card adds to the answer."),
          },
          required: ["number", "symbolism", "meaning", "contribution"],
          additionalProperties: false,
        },
      },
      bigPicture: S("The cards read together as one story that answers the question (3–6 sentences)."),
      tensions: S("Contradictions or tensions between cards, or empty if none."),
      strongest: S("Which cards carry the most weight and why (1–2 sentences)."),
      overlooked: S("What the person may not be considering (1–2 sentences)."),
      takeaway: S("The main takeaway in one sentence."),
      guidance: S("Practical guidance (2–3 sentences)."),
      watch: S("What to pay attention to in the coming days or weeks (1 sentence)."),
      direction: S("A possible direction — framed as potential, not a guaranteed prediction (1–2 sentences)."),
      closingQuestion: S("One reflective question for the person to consider."),
    },
    required: ["opening", "cards", "bigPicture", "tensions", "strongest", "overlooked", "takeaway", "guidance", "watch", "direction", "closingQuestion"],
    additionalProperties: false,
  },
};

export const FOLLOWUP_TOOL = {
  name: "reply",
  description: "Answer the person's follow-up about their current reading.",
  input_schema: {
    type: "object",
    properties: {
      answer: S("The reader's reply (2–6 sentences), grounded in the cards already drawn."),
      offerClarification: { type: "boolean", description: "True only if one clarification card would genuinely help with what they asked." },
    },
    required: ["answer", "offerClarification"],
    additionalProperties: false,
  },
};

export const CLARIFY_TOOL = {
  name: "read_clarifier",
  description: "Read the clarification card in relation to the original reading.",
  input_schema: {
    type: "object",
    properties: {
      symbolism: S("1–2 sentences of relevant imagery."),
      meaning: S("3–5 sentences: what this card clarifies about the aspect asked, read with the original cards."),
      contribution: S("1 sentence: how it changes or confirms the picture."),
    },
    required: ["symbolism", "meaning", "contribution"],
    additionalProperties: false,
  },
};

export const INTAKE_TOOL = {
  name: "intake",
  description: "Understand the person's question before the draw.",
  input_schema: {
    type: "object",
    properties: {
      category: { type: "string", enum: ["general", "love", "career", "money", "growth", "decision", "spiritual"] },
      spread: { type: "string", enum: ["daily", "three", "love", "career", "decision", "celtic"], description: "The most suitable spread." },
      clarifyingQuestion: S("One short question to ask before drawing ONLY if the question is too vague to read well; otherwise empty."),
      reflection: S("One sentence acknowledging what they are really asking, in the reader's voice."),
      sensitive: { type: "boolean", description: "True if the question involves health, legal trouble, self-harm, danger or a crisis." },
    },
    required: ["category", "spread", "clarifyingQuestion", "reflection", "sensitive"],
    additionalProperties: false,
  },
};

const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

/** Fallback text for one card from the knowledge base (used when the AI is unavailable or skipped a card). */
export function baseCardReading(d: DrawnCard, category: Category): CardReading {
  const ctx = category === "love" ? d.card.love : category === "career" ? d.card.career : category === "money" ? d.card.money : d.card.self;
  return { n: d.n, symbolism: d.card.symbols, meaning: `${d.reversed ? d.card.reversed : d.card.upright}. ${ctx}.`, contribution: d.card.advice };
}

/**
 * Accept the AI's reading only for the cards actually drawn: entries are matched by number; unknown numbers are
 * dropped; any card the AI skipped gets the knowledge-base text. Card identity never comes from the AI.
 */
export function cleanReading(raw: unknown, drawn: DrawnCard[], category: Category): Interpretation {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = Array.isArray(o.cards) ? (o.cards as Record<string, unknown>[]) : [];
  const cards = drawn.map((d) => {
    const hit = list.find((x) => x && Number(x.number) === d.n);
    const meaning = str(hit?.meaning, 1500);
    return meaning ? { n: d.n, symbolism: str(hit?.symbolism, 600), meaning, contribution: str(hit?.contribution, 400) } : baseCardReading(d, category);
  });
  return {
    opening: str(o.opening, 800),
    cards,
    bigPicture: str(o.bigPicture, 2000),
    tensions: str(o.tensions, 800),
    strongest: str(o.strongest, 600),
    overlooked: str(o.overlooked, 600),
    takeaway: str(o.takeaway, 400),
    guidance: str(o.guidance, 900),
    watch: str(o.watch, 400),
    direction: str(o.direction, 600),
    closingQuestion: str(o.closingQuestion, 400),
  };
}

/** A complete reading from the knowledge base alone (AI off or failing): honest, structured, never invented. */
export function baseReading(drawn: DrawnCard[], category: Category, patterns: Pattern[], lang: Lang): Interpretation {
  const ar = lang === "ar";
  const cards = drawn.map((d) => baseCardReading(d, category));
  return {
    opening: ar ? "هذه قراءة مبنية على المعاني التقليدية للأوراق التي سحبتها." : "This reading is built from the traditional meanings of the cards you drew.",
    cards,
    bigPicture: patterns.map((p) => (ar ? p.ar : p.en)).join(" · "),
    tensions: "",
    strongest: "",
    overlooked: "",
    takeaway: drawn[0] ? drawn[0].card.advice : "",
    guidance: drawn.map((d) => d.card.advice).join(". "),
    watch: "",
    direction: "",
    closingQuestion: ar ? "ما الذي لفت انتباهك أكثر في هذه الأوراق؟" : "What stood out to you most in these cards?",
    fallback: true,
  };
}

/** The reading so far, as compact context for follow-up questions. */
export function readingMemory(o: { question: string; spreadName: string; cards: DrawnCard[]; reading: Interpretation | null; clarifiers: { card: DrawnCard; aspect: string; reading: CardReading | null }[] }): string {
  return JSON.stringify({
    question: o.question,
    spread: o.spreadName,
    cards: o.cards.map((d) => ({ number: d.n, position: d.position.en, card: d.card.nameEn, orientation: d.reversed ? "reversed" : "upright", reading: o.reading?.cards.find((c) => c.n === d.n)?.meaning ?? "" })),
    summary: o.reading ? { opening: o.reading.opening, bigPicture: o.reading.bigPicture, guidance: o.reading.guidance } : null,
    clarification_cards: o.clarifiers.map((c) => ({ aspect: c.aspect, card: c.card.card.nameEn, orientation: c.card.reversed ? "reversed" : "upright", reading: c.reading?.meaning ?? "" })),
  });
}
