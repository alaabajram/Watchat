import { describe, expect, it } from "vitest";
import { CARD_IDS, CARDS, MEANING_FIELDS, cardOf, withOverrides } from "./cards";
import { cardFromFileName, cutDeck, newDeck, patternsOf, pickCard, positionsFor, remainingSlots, SPREADS, suggestSpread, type Rng } from "./engine";
import { baseReading, cleanReading, type DrawnCard } from "./reader";
import { chunks, readingBeats } from "./beats";
import { cleanTarotSettings, dayNumber, trackOfDay } from "./settings";

/** Small seeded generator so tests are repeatable. */
function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("tarot knowledge base", () => {
  it("has exactly 78 unique cards: 22 majors and 14 per suit", () => {
    expect(CARDS.length).toBe(78);
    expect(new Set(CARD_IDS).size).toBe(78);
    expect(CARDS.filter((c) => c.suit === "major").length).toBe(22);
    for (const s of ["cups", "swords", "wands", "pentacles"]) expect(CARDS.filter((c) => c.suit === s).length).toBe(14);
    expect(cardOf("major-00")?.nameEn).toBe("The Fool");
    expect(cardOf("major-21")?.nameEn).toBe("The World");
    expect(cardOf("swords-03")?.nameEn).toBe("Three of Swords");
    expect(cardOf("pentacles-king")?.nameEn).toBe("King of Pentacles");
  });
  it("every card has every field filled, in both names", () => {
    for (const c of CARDS) {
      for (const f of MEANING_FIELDS) expect(c[f].length, `${c.id}.${f}`).toBeGreaterThan(12);
      expect(c.nameAr.length).toBeGreaterThan(1);
      expect(c.keywordsUp.length).toBeGreaterThan(0);
      expect(c.keywordsRev.length).toBeGreaterThan(0);
    }
  });
  it("the same card reads differently by context", () => {
    const c = cardOf("swords-03")!;
    expect(new Set([c.love, c.career, c.money, c.self]).size).toBe(4);
  });
  it("team overrides replace only filled fields", () => {
    const c = withOverrides(cardOf("major-13")!, { upright: "Transformation, the house way", love: "  " });
    expect(c.upright).toBe("Transformation, the house way");
    expect(c.love).toBe(cardOf("major-13")!.love);
  });
});

describe("spreads", () => {
  it("every spread has the right number of positions with unique keys", () => {
    const sizes: Record<string, number> = { daily: 1, three: 3, love: 5, career: 5, decision: 5, celtic: 10 };
    for (const [id, n] of Object.entries(sizes)) {
      const p = positionsFor(id as never);
      expect(p.length, id).toBe(n);
      expect(new Set(p.map((x) => x.key)).size).toBe(n);
    }
    for (const n of [1, 3, 5, 10]) expect(positionsFor("custom", { size: n }).length).toBe(n);
    for (const v of SPREADS.find((s) => s.id === "three")!.variants!) expect(positionsFor("three", { variant: v.key }).length).toBe(3);
  });
  it("the Celtic Cross keeps the traditional order and the crossing card", () => {
    const p = positionsFor("celtic");
    expect(p.map((x) => x.key)).toEqual(["present", "challenge", "foundation", "recent", "goal", "near", "self", "outside", "hopes", "outcome"]);
    expect(p[1].rotate).toBe(90);
    expect([p[0].x, p[0].y]).toEqual([p[1].x, p[1].y]);
  });
  it("suggests a fitting spread", () => {
    expect(suggestSpread("Should I take the new job or stay?").spread).toBe("decision");
    expect(suggestSpread("Will my relationship with my partner improve").spread).toBe("love");
    expect(suggestSpread("هل في ترقية بالشغل").spread).toBe("career");
  });
});

describe("deck", () => {
  it("a new deck holds all 78 cards once, shuffled, with both orientations", () => {
    const d = newDeck(seeded(1));
    expect(d.length).toBe(78);
    expect(new Set(d.map((x) => x.c)).size).toBe(78);
    expect(d.map((x) => x.c)).not.toEqual(CARD_IDS);
    expect(d.some((x) => x.r)).toBe(true);
    expect(d.some((x) => !x.r)).toBe(true);
  });
  it("every reading gets a different order", () => {
    expect(newDeck(seeded(1)).map((x) => x.c)).not.toEqual(newDeck(seeded(2)).map((x) => x.c));
  });
  it("the reversed probability is respected", () => {
    expect(newDeck(seeded(3), 0).some((x) => x.r)).toBe(false);
    expect(newDeck(seeded(3), 1).every((x) => x.r)).toBe(true);
  });
  it("Fisher–Yates is unbiased enough: each card lands first about 1/78 of the time", () => {
    const rng = seeded(9);
    const first = new Map<string, number>();
    for (let i = 0; i < 7800; i++) {
      const c = newDeck(rng)[0].c;
      first.set(c, (first.get(c) ?? 0) + 1);
    }
    expect(first.size).toBe(78);
    for (const n of first.values()) expect(n).toBeLessThan(250);
  });
  it("a cut keeps every card and orientation", () => {
    const d = newDeck(seeded(4));
    const cut = cutDeck(d, 30);
    expect(cut[0]).toEqual(d[30]);
    expect(new Set(cut.map((x) => x.c)).size).toBe(78);
  });
  it("picks fill positions in order, never twice, never more than the spread", () => {
    const d = newDeck(seeded(5));
    const pos = positionsFor("three");
    const picks = [];
    for (const slot of [10, 40, 77]) {
      const r = pickCard(d, picks, pos, slot);
      expect(r.ok).toBe(true);
      if (r.ok) picks.push(r.pick);
    }
    expect(picks.map((p) => p.pos)).toEqual(["past", "present", "future"]);
    expect(picks.map((p) => p.c)).toEqual([d[10].c, d[40].c, d[77].c]);
    expect(picks.map((p) => p.r)).toEqual([d[10].r, d[40].r, d[77].r]);
    expect(pickCard(d, picks, [...pos, { ...pos[0], key: "x" }], 10)).toEqual({ ok: false, error: "taken" });
    expect(pickCard(d, picks, pos, 11)).toEqual({ ok: false, error: "full" });
    expect(pickCard(d, picks, pos, 78)).toEqual({ ok: false, error: "bad_slot" });
    expect(remainingSlots(d, picks).length).toBe(75);
  });
});

describe("patterns", () => {
  it("spots dominant suits, majors, repeated numbers and courts", () => {
    const card = (id: string, r = false) => ({ card: cardOf(id)!, r });
    const p = patternsOf([card("cups-02"), card("cups-queen"), card("cups-05"), card("swords-02"), card("wands-king")]).map((x) => x.key);
    expect(p).toContain("suit-cups");
    expect(p).toContain("num-2");
    expect(p).toContain("courts");
    expect(patternsOf([card("major-06"), card("major-15"), card("cups-02")]).map((x) => x.key)).toContain("majors");
  });
});

describe("card pictures by file name", () => {
  const cases: [string, string][] = [
    ["the_fool.jpg", "major-00"],
    ["00-fool.png", "major-00"],
    ["02 The High Priestess.webp", "major-02"],
    ["XIII Death.jpg", "major-13"],
    ["wheel-of-fortune.jpg", "major-10"],
    ["judgment.png", "major-20"],
    ["21.jpg", "major-21"],
    ["ace_of_cups.webp", "cups-ace"],
    ["Queen-of-Swords.JPG", "swords-queen"],
    ["Cups 07.png", "cups-07"],
    ["ten of pentacles.jpg", "pentacles-10"],
    ["page_of_wands.png", "wands-page"],
    ["knight-coins.jpg", "pentacles-knight"],
    ["m13.jpg", "major-13"],
    ["c01.jpg", "cups-ace"],
    ["s14.jpg", "swords-king"],
    ["w12.png", "wands-knight"],
    ["p05.jpg", "pentacles-05"],
    ["الأحمق.jpg", "major-00"],
    ["ملكة الكؤوس.png", "cups-queen"],
    ["holiday photo.jpg", ""],
  ];
  for (const [name, id] of cases) it(name, () => expect(cardFromFileName(name) ?? "").toBe(id));
  it("matches all 78 of a standard named deck", () => {
    const names = CARDS.map((c) => `${c.nameEn.toLowerCase().replace(/ /g, "_")}.jpg`);
    expect(names.map(cardFromFileName)).toEqual(CARD_IDS);
  });
});

describe("the reader's answer", () => {
  const drawn: DrawnCard[] = positionsFor("three").map((position, i) => ({ n: i + 1, position, card: cardOf(["major-06", "cups-02", "major-15"][i])!, reversed: i === 2 }));
  it("keeps only the cards drawn, matched by number, and fills any skipped card from the base", () => {
    const r = cleanReading({ opening: "x", cards: [{ number: 1, symbolism: "s", meaning: "about the lovers", contribution: "c" }, { number: 9, meaning: "invented card" }] }, drawn, "love");
    expect(r.cards.map((c) => c.n)).toEqual([1, 2, 3]);
    expect(r.cards[0].meaning).toBe("about the lovers");
    expect(r.cards.some((c) => c.meaning.includes("invented"))).toBe(false);
    expect(r.cards[2].meaning).toContain(cardOf("major-15")!.reversed);
  });
  it("still gives a structured reading without AI", () => {
    const r = baseReading(drawn, "love", [], "ar");
    expect(r.fallback).toBe(true);
    expect(r.cards.length).toBe(3);
    expect(r.closingQuestion).toBeTruthy();
  });
});

describe("the reading as chat bubbles", () => {
  it("splits long text at sentence ends and keeps short paragraphs whole", () => {
    expect(chunks("One.\nTwo.")).toEqual(["One.", "Two."]);
    const long = Array.from({ length: 12 }, (_, i) => `Sentence number ${i} is here.`).join(" ");
    const parts = chunks(long, 100);
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.every((p) => p.length <= 100)).toBe(true);
    expect(parts.join(" ")).toBe(long);
    expect(chunks("جملة أولى؟ جملة ثانية. ".repeat(20), 80).every((p) => p.length <= 80)).toBe(true);
  });
  it("tells the reading card by card, with the spotlight on the card being read", () => {
    const positions = positionsFor("three");
    const drawn: DrawnCard[] = positions.map((position, i) => ({ n: i + 1, position, card: cardOf(["major-06", "cups-02", "major-15"][i])!, reversed: i === 2 }));
    const reading = baseReading(drawn, "love", [], "en");
    const picks = drawn.map((d, i) => ({ pos: d.position.key, slot: i, r: d.reversed, card: { ...d.card, image: null } }));
    const beats = readingBeats({ reading, positions, picks, patterns: [] } as never, "en");
    expect(beats[0].kind).toBe("note");
    const cardBeats = beats.filter((b) => b.kind === "card");
    expect(cardBeats.map((b) => b.card)).toEqual([0, 1, 2]);
    expect(cardBeats[2].title).toContain("Reversed");
    expect(beats.at(-1)!.kind).toBe("closing");
    expect(new Set(beats.map((b) => b.key)).size).toBe(beats.length);
    expect(readingBeats({ reading: null, positions, picks, patterns: [] } as never, "en")).toEqual([]);
  });
});

describe("ritual music", () => {
  it("plays every track once per round, shuffled, never the same two days running", () => {
    for (const n of [2, 3, 5, 12]) {
      let prev: number | null = null;
      for (let day = 20_000; day < 20_000 + n * 12; day++) {
        const t = trackOfDay(n, day)!;
        expect(t).toBeGreaterThanOrEqual(0);
        expect(t).toBeLessThan(n);
        expect(t).not.toBe(prev);
        prev = t;
      }
      const start = Math.ceil(20_000 / n) * n;
      const round = Array.from({ length: n }, (_, i) => trackOfDay(n, start + i));
      expect(new Set(round).size).toBe(n);
    }
    expect(trackOfDay(0, 1)).toBeNull();
    expect(trackOfDay(1, 99)).toBe(0);
    expect(dayNumber("1970-01-02")).toBe(1);
  });
  it("keeps only stored audio files", () => {
    const s = cleanTarotSettings({ ritualTracks: [{ path: "r2:play/t/a.mp3", name: "Oud" }, { path: "https://evil.example/x.mp3" }, { path: "r2:play/t/b.png" }, "nope"] }, 20);
    expect(s.ritualTracks).toEqual([{ path: "r2:play/t/a.mp3", name: "Oud" }]);
  });
});
