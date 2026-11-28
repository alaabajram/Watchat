// Local intent classifier for typed Hot Seat answers (pure, Arabic + English, no AI). Keyword and phrase
// matching, emoji, question marks and a few patterns, plus extra keywords the episode supplies per question.
// It returns a confidence score; the engine only trusts it above a threshold and otherwise uses a safe,
// generic reaction — it never pretends to understand more than it does.

import type { Lang, ReactionKey } from "./types";

/** Everything the classifier can detect. Some map to the same host reaction (see `reactionFor`). */
export type Intent = ReactionKey | "story" | "sarcastic" | "question" | "inappropriate";
export type Classified = { intent: Intent; confidence: number; scores: Partial<Record<Intent, number>> };

/** Lowercase, no diacritics, unified Arabic letters, no punctuation (except ? ؟ kept as a marker). */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, "") // tashkeel + tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}\s?؟]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type Lexicon = Partial<Record<Intent, string[]>>;

// Words and phrases, written already normalised. Multi-word phrases count double.
const EN: Lexicon = {
  agree: ["yes", "yeah", "yep", "yup", "sure", "agree", "agreed", "definitely", "absolutely", "of course", "totally", "exactly", "100", "for sure", "true", "right", "i would", "i do", "i will", "obviously", "always", "100%"],
  disagree: ["no", "nope", "nah", "never", "disagree", "not at all", "no way", "absolutely not", "hell no", "wrong", "false", "i would not", "i wouldnt", "i dont", "i won't", "i wont", "not really", "not acceptable", "unacceptable"],
  conditional: ["depends", "it depends", "depending", "if", "unless", "only if", "maybe if", "as long as", "in some cases", "sometimes", "case by case", "context"],
  unsure: ["not sure", "dont know", "don't know", "idk", "maybe", "perhaps", "no idea", "hard to say", "confused", "torn", "unsure", "i guess", "hmm", "who knows"],
  funny: ["lol", "lmao", "haha", "hahaha", "rofl", "joking", "kidding", "jk", "funny", "😂"],
  emotional: ["hurt", "sad", "cry", "cried", "heartbroken", "pain", "painful", "scared", "afraid", "love", "betrayed", "angry", "upset", "lonely", "miss", "trauma"],
  story: ["happened to me", "once", "my friend", "my ex", "my mom", "my mother", "my dad", "my sister", "my brother", "when i was", "last year", "true story", "i remember", "i had"],
  sarcastic: ["sure jan", "yeah right", "oh great", "obviously not", "as if", "what a surprise", "wow genius"],
  changed_mind: ["changed my mind", "actually", "on second thought", "wait", "i take it back", "thinking about it", "now that i think", "never mind"],
  refuse: ["skip", "pass", "no comment", "rather not", "not answering", "next", "i plead the fifth", "dont want to answer", "don't want to answer", "private"],
  question: ["why", "how", "what about you", "and you", "what do you think", "what would you"],
};

const AR: Lexicon = {
  agree: ["نعم", "ايه", "ايوه", "اي", "اكيد", "طبعا", "موافق", "موافقه", "صح", "بالضبط", "اكيد اكيد", "يب", "اوكي", "ماشي", "اوافق", "100", "بلا شك", "مزبوط", "صحيح", "اكيد مية بالمية"],
  disagree: ["لا", "لأ", "ابدا", "مستحيل", "ما اوافق", "مش موافق", "غلط", "ولا", "لا طبعا", "ابد", "مو صحيح", "مش صح", "رفض", "ارفض", "ما بقبل", "ما اقبل", "مرفوض", "لا والله"],
  conditional: ["حسب", "على حسب", "يعتمد", "اذا", "لو", "بشرط", "الا اذا", "احيانا", "مش دايما", "حسب الظروف", "تفرق", "يمكن اذا"],
  unsure: ["مش متاكد", "مو متاكد", "ما ادري", "مدري", "ما بعرف", "مش عارف", "يمكن", "ممكن", "محتار", "محتاره", "صعب اقول", "الله اعلم", "لا ادري", "ما اعرف"],
  funny: ["هههه", "ههههه", "هههههه", "خخخ", "ههه", "تمزح", "امزح", "نكته", "😂", "يضحك", "مضحك"],
  emotional: ["قلبي", "زعلت", "حزين", "حزينه", "ابكي", "بكيت", "مجروح", "جرحني", "خايف", "خايفه", "احبه", "احبها", "خيانه", "خانني", "وجع", "مقهور", "تعبت", "وحيد"],
  story: ["صار معي", "مره", "مرة", "لما كنت", "صديقي", "صاحبي", "صاحبتي", "اختي", "اخوي", "امي", "ابوي", "حبيبي السابق", "قصه", "صارت معي", "اتذكر"],
  sarcastic: ["اكيد طبعا", "يا سلام", "عبقري", "صدقت", "ما شاء الله عليك", "اي واضح"],
  changed_mind: ["غيرت رايي", "بصراحه لا", "لحظه", "استنى", "رجعت عن كلامي", "لا خليني اغير", "فكرت فيها", "لا بالعكس"],
  refuse: ["ما ابي اجاوب", "ما بدي جاوب", "بدون تعليق", "عدي", "التالي", "سكيب", "خصوصي", "ما راح اجاوب", "مابي", "ما بدي"],
  question: ["ليش", "ليه", "كيف", "وانت", "وانتي", "وش رايك", "شو رايك", "انت شو", "وانت شو", "شلون"],
};

/** A small deny-list; anything matched gets the episode's polite "keep it clean" line. */
const BLOCKED = ["fuck", "fucking", "shit", "bitch", "slut", "whore", "nigger", "faggot", "cunt", "dick", "pussy", "kys", "kill yourself", "شرموط", "شرموطه", "قحبه", "منيوك", "كس", "زب", "انيك", "نيك", "عاهره", "خول"];

const FUNNY_EMOJI = /[😂🤣😆😹😅😜🤪]/u;
const SAD_EMOJI = /[😢😭💔🥺😞😔😿]/u;

function hit(text: string, words: string[], phrase: string): number {
  // Whole-word match for single words, substring for phrases.
  if (phrase.includes(" ")) return text.includes(phrase) ? 2 : 0;
  return words.includes(phrase) ? 1 : 0;
}

export type ClassifyOptions = { lang: Lang; extra?: Partial<Record<ReactionKey, string[]>> };

export function classify(raw: string, opts: ClassifyOptions): Classified {
  const text = normalize(raw);
  const words = text.replace(/[?؟]/g, " ").split(" ").filter(Boolean);
  const scores: Partial<Record<Intent, number>> = {};
  const add = (k: Intent, n: number) => (scores[k] = (scores[k] ?? 0) + n);
  if (!text && !FUNNY_EMOJI.test(raw) && !SAD_EMOJI.test(raw)) return { intent: "unexpected", confidence: 0, scores };

  const blockedHit = BLOCKED.some((b) => (b.includes(" ") ? text.includes(b) : words.includes(normalize(b))));
  if (blockedHit) return { intent: "inappropriate", confidence: 1, scores: { inappropriate: 5 } };

  for (const lex of [EN, AR]) {
    for (const [intent, list] of Object.entries(lex) as [Intent, string[]][]) {
      for (const p of list) {
        const n = hit(text, words, normalize(p));
        // Refusing or changing your mind are explicit phrases: they outweigh the "no" inside them.
        if (n) add(intent, n * (intent === "refuse" || intent === "changed_mind" ? 1.5 : 1));
      }
    }
  }
  for (const [intent, list] of Object.entries(opts.extra ?? {}) as [ReactionKey, string[]][]) {
    for (const p of list) {
      const np = normalize(p);
      if (!np) continue;
      if (np.includes(" ") ? text.includes(np) : words.includes(np)) add(intent, 2);
    }
  }
  if (FUNNY_EMOJI.test(raw)) add("funny", 2);
  // Laughter in any spelling: hahah, hehe, lolll, ههههه, خخخخ.
  if (words.some((w) => /^(a?h+a+){2,}h*$|^(h+e+){2,}h*$|^lo+l+$|^l+m+a+o+$|^ه{3,}$|^خ{3,}$/.test(w))) add("funny", 2);
  if (SAD_EMOJI.test(raw)) add("emotional", 2);
  if (/[?؟]\s*$/.test(raw.trim())) add("question", 1.5);
  // "No" opening a sentence is a strong disagreement, "yes" a strong agreement.
  if (/^(no|nope|nah|لا|لأ|ابدا)\b/.test(text)) add("disagree", 1);
  if (/^(yes|yeah|sure|نعم|ايه|اكيد|طبعا)\b/.test(text)) add("agree", 1);
  // A long answer with "I"/"my" reads as a personal story.
  if (words.length >= 18 && /\b(i|my|me)\b|انا|عندي|معي/.test(text)) add("story", 1);
  // "Yes but…" / "no but…" is conditional.
  if (/\b(but|unless)\b|بس |لكن/.test(text) && (scores.agree || scores.disagree)) add("conditional", 1.5);
  if (scores.changed_mind && words.length <= 3 && text === "wait") scores.changed_mind = 0.5;

  const ranked = (Object.entries(scores) as [Intent, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return { intent: "unexpected", confidence: 0, scores };
  const [top, second] = ranked;
  const lead = top[1] - (second?.[1] ?? 0);
  // Confidence grows with the winning score and its lead over the runner-up.
  const confidence = Math.max(0, Math.min(1, 0.35 + 0.15 * Math.min(top[1], 3) + 0.2 * Math.min(lead, 1.5)));
  return { intent: top[0], confidence: Number(confidence.toFixed(2)), scores };
}

/** The host reaction used for a detected intent. */
export function reactionFor(intent: Intent): ReactionKey {
  if (intent === "story") return "emotional";
  if (intent === "sarcastic") return "funny";
  if (intent === "question" || intent === "inappropriate") return "unexpected";
  return intent;
}

/** Below this, typed answers get the safe generic reaction. */
export const MIN_CONFIDENCE = 0.55;
