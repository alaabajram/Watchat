import { describe, expect, it } from "vitest";
import { classify, MIN_CONFIDENCE, normalize } from "./classify";
import { answer, computeVerdict, current, matchOption, newSession, open, pathLength, readState } from "./engine";
import { community } from "./results";
import { STARTER_EPISODE } from "./starter";
import { cleanPackage } from "./types";
import { hasErrors, validatePackage } from "./validate";

const pkg = cleanPackage(STARTER_EPISODE);

describe("hot seat package", () => {
  it("the starter episode passes validation in both languages", () => {
    const issues = validatePackage(pkg, { langs: ["ar", "en"] });
    expect(issues.filter((i) => i.level === "error")).toEqual([]);
  });

  it("finds loops, dead links and missing languages", () => {
    const broken = cleanPackage({ ...STARTER_EPISODE, stages: STARTER_EPISODE.stages.map((s) => (s.id === "twist" ? { ...s, next: "main" } : s)) });
    expect(validatePackage(broken, { langs: ["ar", "en"] }).some((i) => /loop/.test(i.message))).toBe(true);
    const dead = cleanPackage({ ...STARTER_EPISODE, stages: STARTER_EPISODE.stages.map((s) => (s.id === "main" ? { ...s, next: "nowhere" } : s)) });
    expect(hasErrors(validatePackage(dead, { langs: ["en"] }))).toBe(true);
    const englishOnly = cleanPackage({ ...STARTER_EPISODE, title: { en: "Only English" } });
    expect(validatePackage(englishOnly, { langs: ["ar", "en"] }).some((i) => i.where === "language")).toBe(true);
    expect(validatePackage(englishOnly, { langs: ["en"] }).some((i) => i.where === "language")).toBe(false);
  });

  it("flags unsafe wording", () => {
    const bad = cleanPackage({ ...STARTER_EPISODE, closing: [{ ar: "x", en: "go kill yourself" }] });
    expect(validatePackage(bad, { langs: ["ar", "en"] }).some((i) => /Unsafe/.test(i.message))).toBe(true);
  });
});

describe("classifier", () => {
  it("normalises Arabic letters and marks", () => {
    expect(normalize("أَكيـــد! إنّه")).toBe("اكيد انه");
  });

  it("reads clear answers in both languages", () => {
    expect(classify("Absolutely not, never", { lang: "en" }).intent).toBe("disagree");
    expect(classify("yes of course", { lang: "en" }).intent).toBe("agree");
    expect(classify("it depends on the situation", { lang: "en" }).intent).toBe("conditional");
    expect(classify("لا مستحيل", { lang: "ar" }).intent).toBe("disagree");
    expect(classify("اكيد طبعا", { lang: "ar" }).intent).toBe("agree");
    expect(classify("مدري والله", { lang: "ar" }).intent).toBe("unsure");
    expect(classify("😂😂😂", { lang: "ar" }).intent).toBe("funny");
    expect(classify("I changed my mind", { lang: "en" }).intent).toBe("changed_mind");
    expect(classify("no comment", { lang: "en" }).intent).toBe("refuse");
  });

  it("is honest about what it doesn't understand", () => {
    const c = classify("purple bananas on Tuesday", { lang: "en" });
    expect(c.confidence).toBeLessThan(MIN_CONFIDENCE);
    expect(classify("you are a bitch", { lang: "en" }).intent).toBe("inappropriate");
  });

  it("uses the episode's own keywords", () => {
    expect(classify("the best friend", { lang: "en", extra: { disagree: ["best friend"] } }).intent).toBe("disagree");
  });
});

describe("show runner", () => {
  it("plays a full conversation with taps to a verdict", () => {
    const s = newSession("en", 1000);
    const o = open(pkg, s, "seed");
    expect(o.replies.map((r) => r.id)).toEqual(["go", "unsure"]);
    let t = answer(pkg, s, { option: "go" }, "seed");
    expect(s.at).toBe("main");
    expect(t.replies.length).toBe(3);
    t = answer(pkg, s, { option: "no" }, "seed");
    expect(s.at).toBe("no");
    t = answer(pkg, s, { option: "still" }, "seed");
    expect(s.at).toBe("twist");
    t = answer(pkg, s, { option: "friend" }, "seed");
    expect(t.done).toBe(true);
    // ice 3 + 2 = 5, detector 1 + 2 + 2 = 5: a tie goes to the verdict listed first.
    expect(s.scores).toEqual({ ice: 5, detector: 5 });
    expect(t.verdict?.id).toBe("ice");
    expect(s.picks).toEqual({ main: "no", no: "still", twist: "friend" });
  });

  it("branches converge and typed answers work, with honest fallbacks", () => {
    const s = newSession("ar");
    open(pkg, s, "x");
    answer(pkg, s, { text: "يلا" }, "x");
    expect(s.at).toBe("main");
    answer(pkg, s, { text: "على حسب شو كانوا يحكوا" }, "x");
    expect(s.at).toBe("dep");
    expect(s.picks.main).toBe("depends");
    // Nonsense → the host pulls them back to the question (twice), then accepts it so nobody gets stuck.
    const n1 = answer(pkg, s, { text: "زرافة طائرة" }, "x");
    expect(s.at).toBe("dep");
    expect(n1.replies.length).toBeGreaterThan(0);
    expect(n1.messages.length).toBe(2);
    answer(pkg, s, { text: "ههههههه" }, "x");
    expect(s.at).toBe("dep");
    answer(pkg, s, { text: "زرافة طائرة" }, "x");
    expect(s.at).toBe("twist");
    expect(s.intents.at(-1)!.confidence).toBeLessThan(MIN_CONFIDENCE);
    const t = answer(pkg, s, { text: "التنين" }, "x");
    expect(t.done).toBe(true);
    expect(s.picks.twist).toBe("both");
    expect(s.free).toBe(6);
  });

  it("inappropriate text gets one warning, then moves on (no loops)", () => {
    const s = newSession("en");
    open(pkg, s, "y");
    answer(pkg, s, { option: "go" }, "y");
    answer(pkg, s, { text: "fuck this" }, "y");
    expect(s.at).toBe("main");
    answer(pkg, s, { text: "shit" }, "y");
    expect(s.at).not.toBe("main");
  });

  it("never repeats a variation while fresh ones are left, and the path length is bounded", () => {
    expect(pathLength(pkg)).toBe(4);
    const s = newSession("en");
    open(pkg, s, "z");
    answer(pkg, s, { option: "go" }, "z");
    answer(pkg, s, { option: "no" }, "z");
    expect(new Set(s.used).size).toBe(s.used.length);
  });

  it("resumes from saved state", () => {
    const s = newSession("en");
    open(pkg, s, "r");
    answer(pkg, s, { option: "go" }, "r");
    const back = readState(JSON.parse(JSON.stringify(s)), "en");
    expect(current(pkg, back).replies.map((r) => r.id)).toEqual(["no", "depends", "yes"]);
    expect(readState({ junk: true }, "ar").at).toBe("welcome");
  });

  it("verdict is the highest score, ties go to the first listed", () => {
    expect(computeVerdict(pkg, { therapist: 4, ice: 1 })?.id).toBe("therapist");
    expect(computeVerdict(pkg, {})?.id).toBe("ice");
  });
});

describe("community results", () => {
  it("only real votes, percentages add up, the viewer's side is marked", () => {
    const votes = [
      { stage_id: "main", option_id: "no", viewer_id: "a" },
      { stage_id: "main", option_id: "no", viewer_id: "b" },
      { stage_id: "main", option_id: "yes", viewer_id: "c" },
      { stage_id: "main", option_id: "depends", viewer_id: "d" },
      { stage_id: "twist", option_id: "friend", viewer_id: "a" },
      { stage_id: "twist", option_id: "partner", viewer_id: "b" },
    ];
    const c = community(pkg, votes, { main: "no", twist: "friend" }, "en");
    expect(c.total).toBe(4);
    expect(c.agree + c.disagree + c.unsure).toBe(100);
    expect(c.agree).toBe(50);
    expect(c.questions.find((q) => q.stageId === "main")!.rows.find((r) => r.mine)!.id).toBe("no");
    expect(c.popular?.pct).toBe(50);
    expect(c.controversial).not.toBeNull();
    expect(community(pkg, [], {}, "en").total).toBe(0);
  });
});

import { cleanSettings, mergeReactions, nextStep, OUTLINE_TOOL, REACTIONS_TOOL } from "./generate";

describe("show creator pipeline", () => {
  it("steps: outline first, then one response library per question, then done", () => {
    expect(nextStep(null)).toEqual({ kind: "outline" });
    const outline = cleanPackage({ ...STARTER_EPISODE, stages: STARTER_EPISODE.stages.map((s) => ({ ...s, reactions: {} })) });
    expect(nextStep(outline)).toEqual({ kind: "reactions", stageId: "main" });
    expect(nextStep(pkg)).toBeNull();
  });

  it("merging a library keeps only forward branches", () => {
    const outline = cleanPackage({ ...STARTER_EPISODE, stages: STARTER_EPISODE.stages.map((s) => ({ ...s, reactions: {} })) });
    const merged = mergeReactions(outline, "no", {
      reactions: { agree: [{ text: { ar: "أ", en: "a" }, next: "main" }], disagree: [{ text: { ar: "ب", en: "b" }, next: "twist" }], unexpected: [{ text: { ar: "ج", en: "c" }, next: "" }] },
      keywords: { agree: ["yes"] },
    });
    const stage = merged.stages.find((s) => s.id === "no")!;
    expect(stage.reactions.agree?.[0].next).toBeUndefined(); // back to "main" dropped
    expect(stage.reactions.disagree?.[0].next).toBe("twist");
    expect(stage.keywords.agree).toEqual(["yes"]);
    expect(nextStep(merged)).toEqual({ kind: "reactions", stageId: "main" });
  });

  it("settings are clamped and tools are strict (every property required)", () => {
    expect(cleanSettings({ stages: 99, variations: 0, language: "fr" })).toMatchObject({ stages: 6, variations: 1, language: "both" });
    const strict = (schema: Record<string, unknown>): boolean => {
      if (schema.type === "object") {
        const props = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
        return schema.additionalProperties === false && JSON.stringify([...(schema.required as string[])].sort()) === JSON.stringify(Object.keys(props).sort()) && Object.values(props).every(strict);
      }
      if (schema.type === "array") return strict(schema.items as Record<string, unknown>);
      return true;
    };
    expect(strict(OUTLINE_TOOL.input_schema)).toBe(true);
    expect(strict(REACTIONS_TOOL.input_schema)).toBe(true);
  });
});

import { withShow } from "./card";

describe("hot seat room card", () => {
  const room = { mechanic: "hot_seat", image: "room.jpg", round: { promptAr: "قديم", promptEn: "Old", options: [] }, answered: false, players: 3 };
  const card = { image: "banner.jpg", titleAr: "غني وسخيف؟", titleEn: "Rich and silly?", players: 12, answered: true };
  it("shows the live episode's banner, title, players and answered", () => {
    const r = withShow(room, card);
    expect(r.image).toBe("banner.jpg");
    expect((r.round as unknown as { promptEn: string }).promptEn).toBe("Rich and silly?");
    expect(r.players).toBe(12);
    expect(r.answered).toBe(true);
  });
  it("keeps the room picture when the episode has none, and leaves other rooms alone", () => {
    expect(withShow(room, { ...card, image: null }).image).toBe("room.jpg");
    expect(withShow({ ...room, mechanic: "poll" }, card)).toEqual({ ...room, mechanic: "poll" });
    expect(withShow(room, null)).toBe(room);
  });
  it("works for a room without a round today", () => {
    expect((withShow({ ...room, round: null as unknown }, card).round as unknown as { promptAr: string }).promptAr).toBe("غني وسخيف؟");
  });
});

describe("staying on topic", () => {
  const pkg = cleanPackage(STARTER_EPISODE);
  it("reads laughter in any spelling", () => {
    expect(classify("hahah", { lang: "en" }).intent).toBe("funny");
    expect(classify("hehehe", { lang: "en" }).intent).toBe("funny");
    expect(classify("lolll", { lang: "en" }).intent).toBe("funny");
  });
  it("pulls 'yalla' / 'hahah' back to the question with the buttons, in the viewer's language", () => {
    const s = newSession("en");
    open(pkg, s, "q");
    answer(pkg, s, { option: "go" }, "q");
    const at = s.at;
    const t = answer(pkg, s, { text: "yalla" }, "q");
    expect(s.at).toBe(at);
    expect(t.replies.length).toBeGreaterThan(0);
    expect(t.messages.at(-1)).toBeTruthy();
    expect(Object.keys(s.scores).length).toBe(0);
    answer(pkg, s, { text: "hahah" }, "q");
    expect(s.at).toBe(at);
    expect(s.nudges?.[at]).toBe(2);
  });
  it("a typed answer naming a button counts as that button", () => {
    const stage = pkg.stages[0];
    const o = stage.options[0];
    const word = (o.label.en ?? "").split(" ").find((w) => w.length >= 4 && !stage.options.slice(1).some((x) => (x.label.en ?? "").toLowerCase().includes(w.toLowerCase())));
    if (!word) return;
    expect(matchOption(stage, `well, ${word.toLowerCase()} I guess`)?.id).toBe(o.id);
    expect(matchOption(stage, "zzz")).toBeNull();
  });
});

import { compareAnswers, matchLine, shareFacts } from "./results";

describe("challenge a friend", () => {
  const pkg = cleanPackage(STARTER_EPISODE);
  const polls = pkg.stages.filter((s) => s.poll);
  const a = Object.fromEntries(polls.map((s) => [s.id, s.options[0].id]));
  const b = Object.fromEntries(polls.map((s, i) => [s.id, s.options[i === 0 ? 0 : 1]?.id ?? s.options[0].id]));
  it("compares only questions both answered", () => {
    const m = compareAnswers(pkg, a, b, "en");
    expect(m.total).toBe(polls.length);
    expect(m.same).toBeGreaterThanOrEqual(1);
    expect(compareAnswers(pkg, a, {}, "en").total).toBe(0);
    expect(compareAnswers(pkg, a, a, "en").same).toBe(polls.length);
  });
  it("reads the score", () => {
    expect(matchLine({ same: 3, total: 3 }, "en")).toContain("Twins");
    expect(matchLine({ same: 0, total: 3 }, "en")).toContain("opposites");
    expect(matchLine({ same: 0, total: 0 }, "ar")).toBeTruthy();
  });
  it("only quotes the crowd once five people answered", () => {
    const main = pkg.stages[0];
    const votes = (n: number) => Array.from({ length: n }, (_, i) => ({ stage_id: main.id, option_id: main.options[i % 2].id, viewer_id: `v${i}` }));
    const few = shareFacts(pkg, community(pkg, votes(3), a, "en"), a, "en");
    expect(few.samePct).toBeNull();
    expect(few.bars).toEqual([]);
    expect(few.answer).toBeTruthy();
    const many = shareFacts(pkg, community(pkg, votes(10), a, "en"), a, "en");
    expect(many.samePct).toBe(50);
    expect(many.bars.some((x) => x.mine)).toBe(true);
  });
});
