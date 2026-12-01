// Triage and the playoff (docs/UX_COACH_PLAYOFF.md): what happens after the skills are scored, in code. The flags
// `skillFlags` raises become cards — one skill, one decision — and the six seats the triage leaves go through three
// seeded pairs to the three lead skills. The route emits the form on the turn after the scores (no model call), the
// panel renders it, the member answers once, and the route validates the answers here, writes `skillScores` and
// `leadSkills`, and hands the coach the record as the member's words. Pure — tested. Shared by the route and the
// panel so the ranking the member watches is the ranking the route stores.

import { SKILLS_RUBRIC, skillFlags, skillOf, skillRow, type SkillScore } from "./skills";
import { byRank, rankRows, scoredTable, type MatrixRow, type ScoredRow } from "./rubrics";
import type { JhgNarrative, JhgSkillScore } from "../../careerops/types";
import type { TranscriptTurn } from "./transcript";

export type TriageKind = "unproven" | "loved_not_paid" | "paid_not_loved" | "tie_at_cut" | "drop_three";

export interface TriageOption {
  value: string;
  label: string;
  /** The answer asks for one line — the result with its number, the market that pays. */
  text?: { label: string; placeholder: string };
}

export interface TriageCard {
  id: string;
  kind: TriageKind;
  /** The skill(s) the card is about — one for a skill card, two for the tie, none for drop_three. */
  items: string[];
  /** The one bold line. */
  line: string;
  options: TriageOption[];
  /** drop_three: how many of the ranked rows to pick. */
  pick?: number;
}

export interface TriageAnswer { id: string; choice: string; text?: string; items?: string[] }
export interface PlayoffPick { pair: [string, string]; winner: string }

/** The form the coach's code turn shows: the cards and the rows as they stood. */
export interface PlayoffNote { kind: "skills"; cards: TriageCard[]; rows: ScoredRow[] }
/** The member's answer: the decisions, the pairs, the three — and the rows after triage, as stored. */
export interface PlayedNote { kind: "skills"; answers: TriageAnswer[]; picks: PlayoffPick[]; lead: string[]; rows: ScoredRow[] }

const R = SKILLS_RUBRIC;
export const SEATS = R.cut;
export const LEAD = 3;
export const MAX_ANSWER_CHARS = 200;
export const PLAYOFF_LINE = `Six seats, three go through. The portal's flags first — then the pairs.`;
/** The line when the member asked for the playoff again (§7). */
export const PLAYOFF_AGAIN_LINE = `Again, then — six seats, three go through. The portal's flags first, then the pairs.`;
/** The line when the playoff opens on a conversation that scored before it existed (§6). */
export const PLAYOFF_CATCHUP_LINE = `Your scores are in; the lead skills aren't yet. Six seats, three go through — the portal's flags first, then the pairs.`;
export const PLAYOFF_QUESTION = "Which would you rather be known for in your next move?";
export const DROP_COUNT = 3;

const lower = (s: string) => s.trim().toLowerCase();
const PROOF = R.axes.findIndex((a) => a.key === "proof");

const wholeRow = (s: JhgSkillScore): s is Required<JhgSkillScore> => [s.good, s.love, s.proof, s.pays, s.total, s.rank].every((n) => typeof n === "number");
/** The stored rows as the scored rows the form works on. */
export const storedRows = (stored: readonly JhgSkillScore[] | undefined): ScoredRow[] => (stored ?? []).filter(wholeRow).map((s) => ({ item: s.skill, values: [s.good, s.love, s.proof, s.pays], total: s.total, rank: s.rank }));

/**
 * A conversation in flight when the playoff shipped (docs/UX_COACH_PLAYOFF.md §6): the skills were scored under the old flow, the
 * lead skills were never written, and no turn has shown the playoff — so the route opens it by code on the member's next message
 * instead of calling a model that is now told not to run the pairs. Null in every other state.
 */
export function catchUpPlayoff(narrative: JhgNarrative | undefined, turns: readonly TranscriptTurn[]): PlayoffNote | null {
  if (narrative?.leadSkills?.length) return null;
  if (turns.some((t) => t.role === "coach" && t.playoff)) return null;
  return openPlayoff(narrative);
}

/** The playoff over the skills as stored — for the record's *Run the playoff again ›* and the coach's open_playoff (§7); null without a scored table. */
export function openPlayoff(narrative: JhgNarrative | undefined): PlayoffNote | null {
  const rows = storedRows(narrative?.skillScores);
  if (rows.length < R.min) return null;
  return { kind: "skills", cards: triageCards(rows), rows };
}

/** The member's words on the turn that opened the playoff — a question the coach still owes an answer to once the record lands. */
export function textBeforePlayoff(turns: readonly TranscriptTurn[], open: PlayoffNote): string | null {
  const i = turns.findIndex((t) => t.role === "coach" && t.playoff === open);
  const prior = i > 0 ? turns[i - 1] : null;
  return prior?.role === "member" && prior.text.trim() ? prior.text.trim() : null;
}

/** The cards the scored rows raise, in the order they are asked: the whole-set card, the skill cards (seats only), the tie last. */
export function triageCards(rows: readonly ScoredRow[]): TriageCard[] {
  const scored: SkillScore[] = rows.map(skillOf);
  const flags = skillFlags(scored);
  const top = new Set(byRank(rows).slice(0, SEATS).map((s) => s.item));
  const out: TriageCard[] = [];
  const scale = flags.find((f) => f.id === "inflated" || f.id === "flat");
  if (scale && rows.length > DROP_COUNT + LEAD) {
    const cells = rows.flatMap((s) => s.values);
    const pct = Math.round((cells.filter((c) => c >= 4).length / cells.length) * 100);
    const line = scale.id === "inflated" ? `${pct}% of your numbers are 4 or 5 — the scale isn't separating anything. Which three would you drop first?` : `The totals are within 2 points of each other — nothing stands out yet. Which three would you drop first?`;
    out.push({ id: "drop_three", kind: "drop_three", items: [], line, options: [{ value: "drop", label: "They sit out" }], pick: DROP_COUNT });
  }
  for (const item of flags.find((f) => f.id === "unproven")?.items ?? []) {
    if (!top.has(item)) continue;
    out.push({ id: `unproven:${item}`, kind: "unproven", items: [item], line: `${item} is in your top ${SEATS} with nothing to show yet. One result with a number — or it sits out the playoff.`, options: [
      { value: "number", label: "Here's the number ›", text: { label: "The result, with its number", placeholder: "Cut release time from 6 weeks to 2" } },
      { value: "out", label: "It sits out" },
    ] });
  }
  for (const item of flags.find((f) => f.id === "paid_not_loved")?.items ?? []) {
    if (!top.has(item)) continue;
    out.push({ id: `paid_not_loved:${item}`, kind: "paid_not_loved", items: [item], line: `${item} pays well and you'd rather not. A lead skill you dislike is a job you'll leave.`, options: [
      { value: "out", label: "Take it out" },
      { value: "in", label: "Keep it in" },
    ] });
  }
  for (const item of flags.find((f) => f.id === "loved_not_paid")?.items ?? []) {
    if (!top.has(item)) continue;
    out.push({ id: `loved_not_paid:${item}`, kind: "loved_not_paid", items: [item], line: `${item} — you'd do it unpaid; the market rarely pays. A passion, not a lead skill.`, options: [
      { value: "passion", label: "Agreed — a passion" },
      { value: "market", label: "Keep it in — I know a market ›", text: { label: "The market that pays for it", placeholder: "Corporate training teams in fintech" } },
    ] });
  }
  const tie = flags.find((f) => f.id === "tie_at_cut");
  if (tie?.items?.length === 2) {
    const [a, b] = tie.items;
    const total = rows.find((s) => s.item === a)?.total ?? 0;
    out.push({ id: "tie_at_cut", kind: "tie_at_cut", items: [a, b], line: `${a} and ${b} tie at ${total} on the cut line. Which belongs above it?`, options: [{ value: a, label: a }, { value: b, label: b }] });
  }
  return out;
}

export interface Triaged {
  /** The rows after triage — Prove raised where a number was given, the tie's ranks as chosen — ranked. */
  rows: ScoredRow[];
  /** The skills out of the seats, in the order decided. */
  out: string[];
}

/** The rows and the sit-outs the answers leave; answers for cards not in the deck are ignored. */
export function applyTriage(rows: readonly ScoredRow[], cards: readonly TriageCard[], answers: readonly TriageAnswer[]): Triaged {
  const values = new Map(rows.map((s) => [s.item, [...s.values]]));
  const out: string[] = [];
  let tie: { above: string; below: string } | null = null;
  const sitOut = (item: string) => { if (!out.includes(item)) out.push(item); };
  for (const card of cards) {
    const a = answers.find((x) => x.id === card.id);
    if (!a) continue;
    const item = card.items[0];
    if (card.kind === "unproven") { if (a.choice === "number") { const v = values.get(item); if (v) v[PROOF] = Math.max(v[PROOF], 4); } else sitOut(item); }
    else if (card.kind === "paid_not_loved") { if (a.choice === "out") sitOut(item); }
    else if (card.kind === "loved_not_paid") { if (a.choice === "passion") sitOut(item); }
    else if (card.kind === "drop_three") { for (const x of a.items ?? []) sitOut(x); }
    else if (card.kind === "tie_at_cut") { const other = card.items.find((x) => x !== a.choice); if (other && card.items.includes(a.choice)) tie = { above: a.choice, below: other }; }
  }
  const matrixRows: MatrixRow[] = rows.map((s) => ({ item: s.item, values: values.get(s.item)!, ...(s.overrides ? { overrides: s.overrides } : {}) }));
  let ranked = rankRows(matrixRows, R);
  if (tie) {
    const t = tie as { above: string; below: string };
    const above = ranked.find((s) => s.item === t.above), below = ranked.find((s) => s.item === t.below);
    if (above && below && above.rank > below.rank) ranked = ranked.map((s) => (s.item === t.above ? { ...s, rank: below.rank } : s.item === t.below ? { ...s, rank: above.rank } : s));
  }
  return { rows: byRank(ranked), out };
}

/** The seats: the top rows by rank with the sit-outs skipped. */
export const seatsOf = (rows: readonly ScoredRow[], out: readonly string[], n = SEATS): ScoredRow[] => byRank(rows).filter((s) => !out.includes(s.item)).slice(0, n);

/** The seats still in after the picks so far, in seed order. */
export const remainingOf = (seats: readonly ScoredRow[], picks: readonly PlayoffPick[]): ScoredRow[] => {
  const losers = new Set(picks.map((p) => p.pair.find((x) => x !== p.winner)!));
  return seats.filter((s) => !losers.has(s.item));
};

/** The next pair — the highest seat not yet paired against the lowest — or null once three or fewer remain. */
export function nextPair(seats: readonly ScoredRow[], picks: readonly PlayoffPick[]): [ScoredRow, ScoredRow] | null {
  if (remainingOf(seats, picks).length <= LEAD) return null;
  const paired = new Set(picks.flatMap((p) => p.pair));
  const unpaired = seats.filter((s) => !paired.has(s.item));
  if (unpaired.length < 2) return null;
  return [unpaired[0], unpaired[unpaired.length - 1]];
}

/** How many pairs the seats take: one per seat over three. */
export const pairCount = (seats: readonly ScoredRow[]): number => Math.max(0, seats.length - LEAD);

/** The lead skills once no pair is left — null while one is. */
export const leadOf = (seats: readonly ScoredRow[], picks: readonly PlayoffPick[]): string[] | null => (nextPair(seats, picks) ? null : remainingOf(seats, picks).map((s) => s.item));

const samePair = (a: readonly string[], b: readonly string[]) => a.length === 2 && b.length === 2 && ((a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]));

/** The member's answer against the form they were shown: every card answered once with one of its options (its line where it asks for one, its three rows where it asks for them), the picks in the bracket's order, the three the bracket leaves. */
export function parsePlayed(raw: unknown, note: PlayoffNote): { ok: true; played: PlayedNote } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "the answers must be an object" };
  const r = raw as { answers?: unknown; picks?: unknown };
  const answersIn = Array.isArray(r.answers) ? r.answers : [];
  const answers: TriageAnswer[] = [];
  for (const card of note.cards) {
    const a = answersIn.find((x): x is { id: string; choice?: unknown; text?: unknown; items?: unknown } => !!x && typeof x === "object" && (x as { id?: unknown }).id === card.id);
    if (!a) return { ok: false, error: `Not answered yet: ${card.items.join(" and ") || "which three sit out"}` };
    const option = card.options.find((o) => o.value === a.choice);
    if (!option) return { ok: false, error: `"${a.choice}" is not an answer to that card` };
    const text = typeof a.text === "string" ? a.text.trim().slice(0, MAX_ANSWER_CHARS) : "";
    if (option.text && !text) return { ok: false, error: `${card.items[0]} needs its line` };
    let items: string[] | undefined;
    if (card.pick) {
      const picked = Array.isArray(a.items) ? a.items.filter((x): x is string => typeof x === "string") : [];
      const matched = picked.map((p) => note.rows.find((s) => lower(s.item) === lower(p))?.item).filter((x): x is string => !!x);
      if (new Set(matched).size !== card.pick) return { ok: false, error: `Pick ${card.pick} of your skills to sit out` };
      items = [...new Set(matched)];
    }
    answers.push({ id: card.id, choice: option.value, ...(option.text ? { text } : {}), ...(items ? { items } : {}) });
  }
  const { rows, out } = applyTriage(note.rows, note.cards, answers);
  const seats = seatsOf(rows, out);
  const picksIn = Array.isArray(r.picks) ? r.picks : [];
  const picks: PlayoffPick[] = [];
  for (const p of picksIn) {
    const expected = nextPair(seats, picks);
    if (!expected) return { ok: false, error: "The playoff has no pair left to pick" };
    const pick = p as { pair?: unknown; winner?: unknown };
    const pair = Array.isArray(pick.pair) ? pick.pair.filter((x): x is string => typeof x === "string") : [];
    const exp = [expected[0].item, expected[1].item];
    if (!samePair(pair, exp)) return { ok: false, error: `The next pair is ${exp[0]} and ${exp[1]}` };
    if (typeof pick.winner !== "string" || !exp.includes(pick.winner)) return { ok: false, error: `Pick one of ${exp[0]} and ${exp[1]}` };
    picks.push({ pair: [exp[0], exp[1]], winner: pick.winner });
  }
  const lead = leadOf(seats, picks);
  if (!lead) { const n = nextPair(seats, picks)!; return { ok: false, error: `Not picked yet: ${n[0].item} or ${n[1].item}` }; }
  return { ok: true, played: { kind: "skills", answers, picks, lead, rows } };
}

/** One line of the record for a triage answer — the member's block, and the coach's reading. */
export function answerLine(card: TriageCard, a: TriageAnswer): string {
  const item = card.items[0];
  switch (card.kind) {
    case "unproven": return a.choice === "number" ? `${item} — proof: “${a.text}” (Prove raised to 4)` : `${item} — sits out, no number yet`;
    case "paid_not_loved": return a.choice === "out" ? `${item} — taken out` : `${item} — kept in, eyes open`;
    case "loved_not_paid": return a.choice === "passion" ? `${item} — a passion, sits out` : `${item} — kept in; the market: “${a.text}”`;
    case "tie_at_cut": { const other = card.items.find((x) => x !== a.choice); return `${a.choice} above ${other} at the cut`; }
    case "drop_three": return `Sit out: ${(a.items ?? []).join(", ")}`;
  }
}

export const pickLine = (p: PlayoffPick): string => `${p.winner} over ${p.pair.find((x) => x !== p.winner)}`;

/** The stored rows from the played rows — totals and ranks the portal's. */
export const storedSkills = (rows: readonly ScoredRow[]): SkillScore[] => rows.map(skillOf);

/** The record as the coach reads it — the table, the triage, the pairs, the three; nothing left for the model to count or pick. */
export function playedMessage(note: PlayoffNote, played: PlayedNote, before: string | null = null): string {
  const triage = note.cards.length ? note.cards.map((c) => { const a = played.answers.find((x) => x.id === c.id); return a ? `- ${answerLine(c, a)}` : null; }).filter((x): x is string => !!x) : ["- no flags: the scores separate and the top six are proven"];
  const lines = [
    `I scored my ${played.rows.length} skills in the matrix; then the portal ran the triage and the playoff. Totals and ranks are the portal's (total = Good + Love + Prove + Pays; ties: Prove, then Pays, then Love). Stored on the page as jhg.narrative.skillScores and jhg.narrative.leadSkills — do not write either again, do not re-run the flags or the pairs.`,
    "", scoredTable(played.rows.map((s) => skillRow(skillOf(s))), R), "",
    "Triage (my decisions on the portal's flags):", ...triage, "",
    played.picks.length ? `Playoff: ${played.picks.map(pickLine).join("; ")}.` : "Playoff: three seats or fewer — no pairs were needed.",
    `Lead skills (stored): ${played.lead.join(", ")}.`, "",
    "Read the record back in two lines, ask about anything I kept in against a flag if you want, then go to the competencies.",
  ];
  if (before) lines.push("", `Before the playoff I also said: “${before}” — answer that too.`);
  return lines.join("\n");
}

/** "Triage and playoff — lead skills: a, b, c" — the recap line for a played turn. */
export const playedRecap = (played: PlayedNote): string => `Triage and playoff — lead skills: ${played.lead.join(", ")}`;
