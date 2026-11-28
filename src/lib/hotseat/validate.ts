// Checks an episode package before it can be approved (pure): structure, transitions, dead ends and loops,
// missing branches and reactions, language coverage, unsafe words and lengths. Errors block approval;
// warnings show in the admin but don't (the engine has safe fallbacks for them).

import { REACTION_KEYS, type Lang, type Package, type T } from "./types";

export type Issue = { level: "error" | "warning"; where: string; message: string };

/** Reactions every question should have (the rest fall back to "unexpected"). */
export const CORE_REACTIONS = ["agree", "disagree", "unsure", "unexpected", "refuse"] as const;

const UNSAFE = [/\bkill (your|him|her)self\b/i, /\bsuicide\b/i, /\bnigg/i, /\bfag/i, /\bslut\b/i, /\bwhore\b/i, /قحب/, /شرموط/, /انتحار/, /اقتل نفسك/];

export function langsFor(setting: string): Lang[] {
  return setting === "ar" ? ["ar"] : setting === "en" ? ["en"] : ["ar", "en"];
}

export function validatePackage(pkg: Package, opts: { langs: Lang[]; minVariations?: number }): Issue[] {
  const issues: Issue[] = [];
  const err = (where: string, message: string) => issues.push({ level: "error", where, message });
  const warn = (where: string, message: string) => issues.push({ level: "warning", where, message });
  const minVar = opts.minVariations ?? 2;

  // Language + safety + length on every text.
  let missing = 0;
  const check = (where: string, t: T | undefined, required = true) => {
    if (!t) return;
    for (const l of opts.langs) if (required && !t[l]) missing += 1;
    for (const v of [t.ar, t.en]) {
      if (!v) continue;
      if (UNSAFE.some((r) => r.test(v))) err(where, `Unsafe wording: “${v.slice(0, 60)}…”`);
      if (v.length > 650) warn(where, "A message is very long for a chat bubble.");
    }
  };

  if (!pkg.title.ar && !pkg.title.en) err("episode", "The episode needs a title.");
  check("title", pkg.title);
  check("topic", pkg.topic);
  if (!pkg.opening.length) err("opening", "Add an opening monologue.");
  pkg.opening.forEach((t, i) => check(`opening ${i + 1}`, t));
  check("ready", pkg.ready.go);
  check("ready", pkg.ready.unsure);
  [...pkg.readyReactions.go, ...pkg.readyReactions.unsure].forEach((t) => check("ready reactions", t));
  if (!pkg.readyReactions.go.length) warn("ready reactions", "No reaction to “Let's go”.");

  // Stages.
  if (pkg.stages.length < 2) err("stages", "An episode needs at least two questions.");
  const ids = new Set<string>();
  for (const s of pkg.stages) {
    if (ids.has(s.id)) err(`stage ${s.id}`, "Two stages share the same id.");
    ids.add(s.id);
  }
  const verdictIds = new Set(pkg.verdicts.map((v) => v.id));
  for (const s of pkg.stages) {
    const where = `stage ${s.id}`;
    if (!s.ask.length) err(where, "The host has no question here.");
    s.ask.forEach((t) => check(where, t));
    if (s.options.length < 2) err(where, "Give at least two quick replies.");
    const optIds = new Set<string>();
    for (const o of s.options) {
      if (optIds.has(o.id)) err(where, "Two quick replies share an id.");
      optIds.add(o.id);
      check(where, o.label);
      for (const k of Object.keys(o.points)) if (!verdictIds.has(k)) err(where, `A quick reply gives points to an unknown verdict “${k}”.`);
    }
    if (s.next !== "verdict" && !ids.has(s.next)) err(where, `Goes to “${s.next}”, which doesn't exist.`);
    for (const k of REACTION_KEYS) {
      const rs = s.reactions[k] ?? [];
      rs.forEach((r) => {
        check(where, r.text);
        if (r.next && r.next !== "verdict" && !ids.has(r.next)) err(where, `A “${k}” reaction goes to “${r.next}”, which doesn't exist.`);
      });
    }
    const missingCore = CORE_REACTIONS.filter((k) => !(s.reactions[k]?.length));
    if (missingCore.includes("unexpected")) err(where, "No reaction for unexpected answers (needed for typed answers).");
    const others = missingCore.filter((k) => k !== "unexpected");
    if (others.length) warn(where, `No reactions for: ${others.join(", ")} (a generic line will be used).`);
    const thin = REACTION_KEYS.filter((k) => (s.reactions[k]?.length ?? 0) > 0 && (s.reactions[k]?.length ?? 0) < minVar);
    if (thin.length) warn(where, `Fewer than ${minVar} variations for: ${thin.join(", ")}.`);
  }

  // Transitions: no loops, every stage reachable and able to finish.
  const edges = new Map<string, Set<string>>();
  for (const s of pkg.stages) {
    const out = new Set<string>([s.next]);
    for (const rs of Object.values(s.reactions)) for (const r of rs ?? []) if (r.next) out.add(r.next);
    edges.set(s.id, out);
  }
  const state = new Map<string, "visiting" | "done">();
  const visit = (id: string): boolean => {
    if (id === "verdict" || !edges.has(id)) return true;
    if (state.get(id) === "visiting") return false;
    if (state.get(id) === "done") return true;
    state.set(id, "visiting");
    for (const n of edges.get(id)!) if (!visit(n)) return false;
    state.set(id, "done");
    return true;
  };
  if (pkg.stages[0] && !visit(pkg.stages[0].id)) err("branches", "The conversation can loop back on itself. Every path must move forward to the verdict.");
  const reach = new Set<string>();
  const walk = (id: string) => {
    if (id === "verdict" || reach.has(id) || !edges.has(id)) return;
    reach.add(id);
    edges.get(id)!.forEach(walk);
  };
  if (pkg.stages[0]) walk(pkg.stages[0].id);
  for (const s of pkg.stages) if (!reach.has(s.id)) warn(`stage ${s.id}`, "No path leads here (it will never be asked).");
  if (!pkg.stages.some((s) => s.kind === "twist")) warn("branches", "No hot-seat twist stage.");

  // Verdicts.
  if (pkg.verdicts.length < 3) err("verdicts", "Add at least three verdicts.");
  const reachable = new Set<string>();
  for (const s of pkg.stages) for (const o of s.options) for (const [k, n] of Object.entries(o.points)) if (n > 0) reachable.add(k);
  for (const v of pkg.verdicts) {
    check(`verdict ${v.id}`, v.name);
    check(`verdict ${v.id}`, v.description);
    check(`verdict ${v.id}`, v.commentary);
    check(`verdict ${v.id}`, v.share);
    if (!reachable.has(v.id) && v.id !== pkg.verdicts[0].id) warn(`verdict ${v.id}`, "No answer gives points to this verdict, so nobody can get it.");
  }
  pkg.closing.forEach((t) => check("closing", t));
  if (!pkg.closing.length) warn("closing", "No closing line (a default one will be used).");

  if (missing) err("language", `${missing} text${missing === 1 ? " is" : "s are"} missing in ${opts.langs.join(" + ")}.`);
  return issues;
}

export const hasErrors = (issues: Issue[]) => issues.some((i) => i.level === "error");
