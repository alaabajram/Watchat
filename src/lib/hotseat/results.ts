// Community results (pure): real vote counts only — percentages are computed here, never stored or invented.

import { pickLang, type Lang, type Package } from "./types";

export type VoteRow = { stage_id: string; option_id: string; viewer_id: string };
export type QuestionResult = { stageId: string; question: string; total: number; rows: { id: string; label: string; count: number; pct: number; mine: boolean }[] };
export type Community = {
  total: number;
  /** On the main question: same answer as the viewer, a different one, and the unsure answers. */
  agree: number;
  disagree: number;
  unsure: number;
  questions: QuestionResult[];
  popular: { question: string; answer: string; pct: number } | null;
  controversial: { question: string; split: string } | null;
};

function pcts(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return counts.map(() => 0);
  const exact = counts.map((c) => (c * 100) / total);
  const out = exact.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  exact
    .map((e, i) => ({ i, r: e - Math.floor(e) }))
    .sort((a, b) => b.r - a.r)
    .forEach(({ i }) => {
      if (left > 0) {
        out[i] += 1;
        left -= 1;
      }
    });
  return out;
}

export function community(pkg: Package, votes: VoteRow[], mine: Record<string, string>, lang: Lang): Community {
  const questions: QuestionResult[] = pkg.stages
    .filter((s) => s.poll)
    .map((s) => {
      const counts = s.options.map((o) => votes.filter((v) => v.stage_id === s.id && v.option_id === o.id).length);
      const p = pcts(counts);
      return {
        stageId: s.id,
        question: pickLang(s.ask[0], lang),
        total: counts.reduce((a, b) => a + b, 0),
        rows: s.options.map((o, i) => ({ id: o.id, label: pickLang(o.label, lang), count: counts[i], pct: p[i], mine: mine[s.id] === o.id })),
      };
    })
    .filter((q) => q.total > 0);

  const main = pkg.stages[0];
  const mainVotes = votes.filter((v) => v.stage_id === main?.id);
  const myMain = main ? mine[main.id] : undefined;
  const unsureIds = new Set(main?.options.filter((o) => o.intent === "unsure" || o.intent === "conditional").map((o) => o.id) ?? []);
  const total = mainVotes.length;
  const [agree, unsure, disagree] = pcts([
    mainVotes.filter((v) => v.option_id === myMain).length,
    mainVotes.filter((v) => v.option_id !== myMain && unsureIds.has(v.option_id)).length,
    mainVotes.filter((v) => v.option_id !== myMain && !unsureIds.has(v.option_id)).length,
  ]);

  let popular: Community["popular"] = null;
  let controversial: Community["controversial"] = null;
  for (const q of questions) {
    const top = [...q.rows].sort((a, b) => b.pct - a.pct)[0];
    if (top && (!popular || top.pct > popular.pct)) popular = { question: q.question, answer: top.label, pct: top.pct };
  }
  // The most split question: the smallest gap between its top two answers (needs at least 2 answers voted).
  let gap = Infinity;
  for (const q of questions) {
    const [a, b] = [...q.rows].sort((x, y) => y.pct - x.pct);
    if (a && b && b.count > 0 && a.pct - b.pct < gap) {
      gap = a.pct - b.pct;
      controversial = { question: q.question, split: `${a.label} ${a.pct}% · ${b.label} ${b.pct}%` };
    }
  }
  return { total, agree, disagree, unsure, questions, popular, controversial };
}

/** "How well do you match me?": the poll questions both answered, and which answers were the same. */
export type Match = { same: number; total: number; rows: { question: string; mine: string; theirs: string; same: boolean }[] };

export function compareAnswers(pkg: Package, mine: Record<string, string>, theirs: Record<string, string>, lang: Lang): Match {
  const rows = pkg.stages
    .filter((s) => s.poll && mine[s.id] && theirs[s.id])
    .map((s) => {
      const label = (id: string) => pickLang(s.options.find((o) => o.id === id)?.label, lang);
      return { question: pickLang(s.ask[0], lang), mine: label(mine[s.id]), theirs: label(theirs[s.id]), same: mine[s.id] === theirs[s.id] };
    });
  return { same: rows.filter((r) => r.same).length, total: rows.length, rows };
}

/** A one-line read of a match score. */
export function matchLine(m: Pick<Match, "same" | "total">, lang: Lang): string {
  const r = m.total ? m.same / m.total : 0;
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  if (!m.total) return L("ما جاوبتوا نفس الأسئلة 🤷", "You didn't answer the same questions 🤷");
  if (r === 1) return L("توأم! نفس الأجوبة بالضبط 👯", "Twins! Exactly the same answers 👯");
  if (r >= 0.66) return L("قريبين كتير من بعض 🤝", "Pretty close 🤝");
  if (r >= 0.34) return L("نص نص 😅", "Half and half 😅");
  return L("عكس بعض تماماً 💥", "Total opposites 💥");
}

/** What the challenge picture says: today's main question, your answer and how many said the same. */
export type ShareFacts = { question: string; answer: string | null; samePct: number | null; voters: number; bars: { label: string; pct: number; mine: boolean }[] };

export function shareFacts(pkg: Package, res: Community | null, mine: Record<string, string>, lang: Lang): ShareFacts {
  const main = pkg.stages[0];
  const q = res?.questions.find((x) => x.stageId === main?.id);
  const answer = main && mine[main.id] ? pickLang(main.options.find((o) => o.id === mine[main.id])?.label, lang) || null : null;
  const voters = q?.total ?? 0;
  // Only quote a share of the crowd once a few people have answered.
  const mineRow = q?.rows.find((r) => r.mine);
  return {
    question: main ? pickLang(main.ask[0], lang) : "",
    answer,
    samePct: voters >= 5 && mineRow ? mineRow.pct : null,
    voters,
    bars: voters >= 5 ? (q?.rows ?? []).map((r) => ({ label: r.label, pct: r.pct, mine: r.mine })) : [],
  };
}
