import { describe, it, expect } from "vitest";
import { RUBRICS, rankRows } from "@/lib/engine/coach/rubrics";
import { mergeSkillScores, skillOf } from "@/lib/engine/coach/skills";
import { PLAYOFF_AGAIN_LINE, PLAYOFF_CATCHUP_LINE, PLAYOFF_LINE, answerLine, applyTriage, catchUpPlayoff, leadOf, openPlayoff, nextPair, pairCount, parsePlayed, playedMessage, playedRecap, seatsOf, storedSkills, textBeforePlayoff, triageCards, type PlayoffNote } from "@/lib/engine/coach/playoff";
import { applyEvent, emptyPending, pendingPlayoffOf, type TranscriptTurn } from "@/lib/engine/coach/transcript";
import { recapOf } from "@/lib/engine/coach/turn";
import { COACH_PROMPTS } from "@/lib/engine/coach/prompts";
import { OPEN_PLAYOFF, coachTools, openPlayoffTool } from "@/lib/engine/coach/tools";

// Triage and the playoff in code (docs/UX_COACH_PLAYOFF.md): the flags become cards, the seats are the top six less the
// sit-outs, three seeded pairs leave three lead skills, the answer is validated against the form shown — and the model
// only reads the record.

const S = RUBRICS.skills;
const row = (item: string, ...values: number[]) => ({ item, values });
// Fifteen skills that separate; two flags in the seats: "Release" unproven (Prove 1), "Teaching" loved but unpaid.
const rows = rankRows([
  row("Release", 5, 5, 1, 5), row("Comms", 4, 4, 3, 4), row("SQL", 4, 3, 4, 3), row("Python", 3, 3, 4, 3), row("Teaching", 4, 5, 3, 1), row("Figma", 3, 3, 3, 3),
  row("Excel", 3, 2, 3, 2), row("Jira", 3, 2, 2, 2), row("Go", 2, 3, 2, 2), row("Rust", 2, 2, 2, 2), row("Sales", 2, 2, 1, 3), row("Writing", 2, 2, 2, 1), row("Design", 1, 3, 1, 1), row("Ops", 1, 1, 2, 1), row("Legal", 1, 1, 1, 1),
], S);
const note = (): PlayoffNote => ({ kind: "skills", cards: triageCards(rows), rows });

describe("triage cards", () => {
  it("raises one card a flagged seat — unproven, loved-not-paid — and none for a flag outside the seats", () => {
    const cards = triageCards(rows);
    expect(cards.map((c) => c.id)).toEqual(["unproven:Release", "loved_not_paid:Teaching"]);
    expect(cards[0].line).toBe("Release is in your top 6 with nothing to show yet. One result with a number — or it sits out the playoff.");
    expect(cards[0].options.map((o) => o.value)).toEqual(["number", "out"]);
    expect(cards[0].options[0].text?.label).toBe("The result, with its number");
    expect(cards[1].options.map((o) => o.label)).toEqual(["Agreed — a passion", "Keep it in — I know a market ›"]);
    // Writing is loved-not-paid too (Love 2 — no); Design has Love 3 — the flag needs ≥ 4. Nothing at rank 7+ gets a card.
    expect(cards.some((c) => c.items.includes("Excel"))).toBe(false);
  });

  it("raises the paid-not-loved card, the tie card with both names, and the whole-set card when the scale does not separate", () => {
    const paid = rankRows([row("SQL", 5, 1, 4, 5), row("a", 4, 4, 4, 4), row("b", 3, 3, 3, 3)], S);
    expect(triageCards(paid).map((c) => c.kind)).toEqual(["paid_not_loved"]);
    expect(triageCards(paid)[0].line).toBe("SQL pays well and you'd rather not. A lead skill you dislike is a job you'll leave.");
    // Ranks 6 and 7 tie at 12: Prove breaks it for the portal; the card asks the member.
    const tie = rankRows([row("a", 5, 5, 5, 5), row("b", 5, 5, 5, 4), row("c", 5, 5, 4, 4), row("d", 5, 4, 4, 4), row("e", 4, 4, 4, 4), row("Excel", 3, 3, 4, 2), row("Figma", 3, 3, 3, 3), row("h", 2, 2, 2, 2)], S);
    const t = triageCards(tie).find((c) => c.kind === "tie_at_cut")!;
    expect(t.items).toEqual(["Excel", "Figma"]);
    expect(t.line).toBe("Excel and Figma tie at 12 on the cut line. Which belongs above it?");
    expect(t.options.map((o) => o.value)).toEqual(["Excel", "Figma"]);
    const flat = rankRows(Array.from({ length: 8 }, (_, i) => row(`s${i}`, 5, 5, i < 6 ? 5 : 4, i < 7 ? 4 : 5)), S);
    const d = triageCards(flat).find((c) => c.kind === "drop_three")!;
    expect(d.pick).toBe(3);
    expect(d.line).toMatch(/^100% of your numbers are 4 or 5/);
  });

  it("raises no card when the scores separate and the seats are proven", () => {
    expect(triageCards(rankRows([row("a", 5, 5, 5, 5), row("b", 4, 4, 4, 4), row("c", 3, 3, 4, 3), row("d", 3, 3, 3, 2), row("e", 2, 3, 3, 2)], S))).toEqual([]);
  });
});

describe("applyTriage and the seats", () => {
  it("raises Prove to 4 for a number, sits a passion out, and refills the seats from rank 7", () => {
    const n = note();
    const { rows: after, out } = applyTriage(n.rows, n.cards, [{ id: "unproven:Release", choice: "number", text: "6 weeks → 2" }, { id: "loved_not_paid:Teaching", choice: "passion" }]);
    expect(after.find((s) => s.item === "Release")!.values).toEqual([5, 5, 4, 5]);
    expect(after.find((s) => s.item === "Release")!.total).toBe(19);
    expect(out).toEqual(["Teaching"]);
    const seats = seatsOf(after, out);
    expect(seats.map((s) => s.item)).toEqual(["Release", "Comms", "SQL", "Python", "Figma", "Excel"]);
    // Teaching keeps its numbers and its rank in the table.
    expect(after.some((s) => s.item === "Teaching")).toBe(true);
  });

  it("holds the member's tie-break: the chosen skill takes rank 6", () => {
    const tie = rankRows([row("a", 5, 5, 5, 5), row("b", 5, 5, 5, 4), row("c", 5, 5, 4, 4), row("d", 5, 4, 4, 4), row("e", 4, 4, 4, 4), row("Excel", 3, 3, 4, 2), row("Figma", 3, 3, 3, 3), row("h", 2, 2, 2, 2)], S);
    const cards = triageCards(tie);
    const { rows: after } = applyTriage(tie, cards, [{ id: "tie_at_cut", choice: "Figma" }]);
    expect(after.find((s) => s.item === "Figma")!.rank).toBe(6);
    expect(after.find((s) => s.item === "Excel")!.rank).toBe(7);
    expect(seatsOf(after, []).map((s) => s.item)).toContain("Figma");
  });

  it("pairs the first unpaired seat with the last — 1 v 6, 2 v 5, 3 v 4 — until three remain; a bye for five seats; none for three", () => {
    const seats = seatsOf(rows, []);
    expect(seats.map((s) => s.item)).toEqual(["Release", "Comms", "SQL", "Python", "Teaching", "Figma"]);
    expect(pairCount(seats)).toBe(3);
    const p1 = nextPair(seats, [])!;
    expect([p1[0].item, p1[1].item]).toEqual(["Release", "Figma"]);
    const picks = [{ pair: ["Release", "Figma"] as [string, string], winner: "Figma" }];
    const p2 = nextPair(seats, picks)!;
    expect([p2[0].item, p2[1].item]).toEqual(["Comms", "Teaching"]);
    picks.push({ pair: ["Comms", "Teaching"], winner: "Comms" });
    const p3 = nextPair(seats, picks)!;
    expect([p3[0].item, p3[1].item]).toEqual(["SQL", "Python"]);
    expect(leadOf(seats, picks)).toBeNull();
    picks.push({ pair: ["SQL", "Python"], winner: "Python" });
    expect(nextPair(seats, picks)).toBeNull();
    expect(leadOf(seats, picks)).toEqual(["Comms", "Python", "Figma"]); // seed order — strongest first
    // Five seats: 1 v 5, 2 v 4, the third has a bye.
    const five = seats.slice(0, 5);
    expect(pairCount(five)).toBe(2);
    const q1 = nextPair(five, [])!;
    expect([q1[0].item, q1[1].item]).toEqual(["Release", "Teaching"]);
    const q2 = nextPair(five, [{ pair: ["Release", "Teaching"], winner: "Release" }])!;
    expect([q2[0].item, q2[1].item]).toEqual(["Comms", "Python"]);
    expect(leadOf(five, [{ pair: ["Release", "Teaching"], winner: "Release" }, { pair: ["Comms", "Python"], winner: "Python" }])).toEqual(["Release", "SQL", "Python"]);
    // Three: the lead skills, no pairs.
    expect(nextPair(seats.slice(0, 3), [])).toBeNull();
    expect(leadOf(seats.slice(0, 3), [])).toEqual(["Release", "Comms", "SQL"]);
  });
});

describe("parsePlayed", () => {
  const answers = [{ id: "unproven:Release", choice: "number", text: " 6 weeks → 2 " }, { id: "loved_not_paid:Teaching", choice: "passion" }];
  it("takes every card answered with one of its options, the picks in the bracket's order, and returns the three", () => {
    const n = note();
    // Teaching sits out, so Excel is the sixth seat: Release v Excel, Comms v Figma, SQL v Python.
    const r = parsePlayed({ answers, picks: [{ pair: ["Excel", "Release"], winner: "Release" }, { pair: ["Comms", "Figma"], winner: "Comms" }, { pair: ["SQL", "Python"], winner: "SQL" }] }, n);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.played.lead).toEqual(["Release", "Comms", "SQL"]);
    expect(r.played.answers[0]).toEqual({ id: "unproven:Release", choice: "number", text: "6 weeks → 2" });
    expect(r.played.picks[0]).toEqual({ pair: ["Release", "Excel"], winner: "Release" }); // in seed order, whatever order it came in
    expect(r.played.rows.find((s) => s.item === "Release")!.values[2]).toBe(4);
    expect(storedSkills(r.played.rows)[0]).toEqual(skillOf(r.played.rows[0]));
  });

  it("refuses an unanswered card, a line left empty, a pick out of order, a winner outside the pair, and an unfinished bracket", () => {
    const n = note();
    expect(parsePlayed({ answers: [answers[0]], picks: [] }, n)).toEqual({ ok: false, error: "Not answered yet: Teaching" });
    expect(parsePlayed({ answers: [{ id: "unproven:Release", choice: "number", text: " " }, answers[1]], picks: [] }, n)).toEqual({ ok: false, error: "Release needs its line" });
    expect(parsePlayed({ answers: [{ id: "unproven:Release", choice: "maybe" }, answers[1]], picks: [] }, n).ok).toBe(false);
    expect(parsePlayed({ answers, picks: [{ pair: ["Comms", "Figma"], winner: "Comms" }] }, n)).toEqual({ ok: false, error: "The next pair is Release and Excel" });
    expect(parsePlayed({ answers, picks: [{ pair: ["Release", "Excel"], winner: "SQL" }] }, n)).toEqual({ ok: false, error: "Pick one of Release and Excel" });
    expect(parsePlayed({ answers, picks: [{ pair: ["Release", "Excel"], winner: "Release" }] }, n)).toEqual({ ok: false, error: "Not picked yet: Comms or Figma" });
    expect(parsePlayed("x", n).ok).toBe(false);
  });

  it("takes the whole-set card's three rows, by name, case-insensitively", () => {
    // Six at 19, then 18 and 17: inflated, no tie at the cut.
    const flat = rankRows(Array.from({ length: 8 }, (_, i) => row(`S${i}`, 5, 5, i < 6 ? 5 : 4, i < 7 ? 4 : 3)), S);
    const n: PlayoffNote = { kind: "skills", cards: triageCards(flat), rows: flat };
    expect(n.cards.map((c) => c.kind)).toEqual(["drop_three"]);
    expect(parsePlayed({ answers: [{ id: "drop_three", choice: "drop", items: ["s7", "S6"] }], picks: [] }, n)).toEqual({ ok: false, error: "Pick 3 of your skills to sit out" });
    const r = parsePlayed({ answers: [{ id: "drop_three", choice: "drop", items: ["s7", "S6", "s5"] }], picks: [{ pair: ["S0", "S4"], winner: "S0" }, { pair: ["S1", "S3"], winner: "S3" }] }, n);
    expect(r.ok && r.played.lead).toEqual(["S0", "S2", "S3"]); // seed order
  });
});

describe("the record", () => {
  it("reads one line a decision and a pair, and tells the coach the table and the three are stored", () => {
    const n = note();
    const r = parsePlayed({ answers: [{ id: "unproven:Release", choice: "number", text: "6 weeks → 2" }, { id: "loved_not_paid:Teaching", choice: "market", text: "fintech L&D" }], picks: [{ pair: ["Release", "Figma"], winner: "Release" }, { pair: ["Comms", "Teaching"], winner: "Teaching" }, { pair: ["SQL", "Python"], winner: "SQL" }] }, n);
    if (!r.ok) throw new Error(r.error);
    expect(answerLine(n.cards[0], r.played.answers[0])).toBe("Release — proof: “6 weeks → 2” (Prove raised to 4)");
    expect(answerLine(n.cards[1], r.played.answers[1])).toBe("Teaching — kept in; the market: “fintech L&D”");
    const m = playedMessage(n, r.played);
    expect(m).toContain("do not write either again");
    expect(m).toContain("| 1 | Release | 5 | 5 | 4 | 5 | **19** |");
    expect(m).toContain("- Teaching — kept in; the market: “fintech L&D”");
    expect(m).toContain("Playoff: Release over Figma; Teaching over Comms; SQL over Python.");
    expect(m).toContain("Lead skills (stored): Release, SQL, Teaching.");
    expect(playedRecap(r.played)).toBe("Triage and playoff — lead skills: Release, SQL, Teaching");
    expect(PLAYOFF_LINE).toContain("Six seats");
  });

  it("rides the stream as a playoff event and waits until a member turn carries the record; the recap names the three", () => {
    const n = note();
    const p = applyEvent(emptyPending(), { type: "playoff", playoff: n });
    expect(p.playoff).toBe(n);
    const turns: TranscriptTurn[] = [{ role: "member", text: "", at: 1, scored: { kind: "skills", rows } }, { role: "coach", text: PLAYOFF_LINE, at: 2, playoff: n }];
    expect(pendingPlayoffOf(turns)).toBe(n);
    expect(pendingPlayoffOf([...turns, { role: "member", text: "what does Prove mean?", at: 3 }])).toBe(n);
    const played = { kind: "skills" as const, answers: [], picks: [], lead: ["Release", "Comms", "SQL"], rows };
    const done: TranscriptTurn[] = [...turns, { role: "member", text: "", at: 4, played }];
    expect(pendingPlayoffOf(done)).toBeNull();
    expect(recapOf(done)).toContain("Member: Triage and playoff — lead skills: Release, Comms, SQL");
  });
});

describe("a conversation in flight when the playoff shipped", () => {
  const stored = storedSkills(rows);
  it("opens the playoff when the skills are scored, the lead skills are not, and no turn has shown it — and only then", () => {
    const turns: TranscriptTurn[] = [{ role: "coach", text: "Teaching is loved but…", at: 1 }, { role: "member", text: "ok, what about Python?", at: 2 }];
    const late = catchUpPlayoff({ skillScores: stored }, turns)!;
    expect(late).not.toBeNull();
    expect(late.rows.map((s) => s.item)).toEqual(rows.map((s) => s.item));
    expect(late.cards.map((c) => c.id)).toEqual(["unproven:Release", "loved_not_paid:Teaching"]);
    expect(catchUpPlayoff({ skillScores: stored, leadSkills: ["Release", "Comms", "SQL"] }, turns)).toBeNull(); // past the playoff
    expect(catchUpPlayoff({ skillScores: stored }, [...turns, { role: "coach", text: PLAYOFF_LINE, at: 3, playoff: late }])).toBeNull(); // already shown
    expect(catchUpPlayoff({ skillScores: stored.slice(0, 2) }, turns)).toBeNull(); // not a table
    expect(catchUpPlayoff(undefined, turns)).toBeNull();
    expect(PLAYOFF_CATCHUP_LINE).toContain("the lead skills aren't yet");
  });

  it("carries the member's words from the turn that opened it into the record, so the coach still answers them", () => {
    const late = catchUpPlayoff({ skillScores: stored }, [])!;
    const turns: TranscriptTurn[] = [{ role: "member", text: "ok, what about Python?", at: 2 }, { role: "coach", text: PLAYOFF_CATCHUP_LINE, at: 3, playoff: late }];
    expect(textBeforePlayoff(turns, late)).toBe("ok, what about Python?");
    expect(textBeforePlayoff([{ role: "member", text: "", at: 2, scored: { kind: "skills", rows } }, turns[1]], late)).toBeNull();
    const r = parsePlayed({ answers: [{ id: "unproven:Release", choice: "out" }, { id: "loved_not_paid:Teaching", choice: "passion" }], picks: [{ pair: ["Comms", "Go"], winner: "Comms" }, { pair: ["SQL", "Excel"], winner: "SQL" }, { pair: ["Python", "Figma"], winner: "Python" }] }, late); // Go beats Jira on Love for the sixth seat
    if (!r.ok) throw new Error(r.error);
    const m = playedMessage(late, r.played, textBeforePlayoff(turns, late));
    expect(m).toContain("Before the playoff I also said: “ok, what about Python?” — answer that too.");
    expect(playedMessage(late, r.played)).not.toContain("Before the playoff");
  });
});

describe("the playoff again", () => {
  it("opens over the skills as stored whatever the lead skills say — from the record's button or the coach's open_playoff tool, Coach 1 only", () => {
    const stored = storedSkills(rows);
    const again = openPlayoff({ skillScores: stored, leadSkills: ["Release", "Comms", "SQL"] })!;
    expect(again.rows.map((s) => s.item)).toEqual(rows.map((s) => s.item));
    expect(again.cards.map((c) => c.id)).toEqual(["unproven:Release", "loved_not_paid:Teaching"]);
    expect(openPlayoff({ skillScores: stored.slice(0, 2) })).toBeNull();
    expect(openPlayoff(undefined)).toBeNull();
    expect(PLAYOFF_AGAIN_LINE).toContain("Again");
    expect(openPlayoffTool("narrative")!.name).toBe(OPEN_PLAYOFF);
    expect(openPlayoffTool("targetCompanies")).toBeNull();
    expect(coachTools("narrative").some((t) => t.name === OPEN_PLAYOFF)).toBe(true);
    expect(coachTools("storyBank").some((t) => t.name === OPEN_PLAYOFF)).toBe(false);
  });
});

describe("mergeSkillScores", () => {
  const stored = [{ skill: "a", good: 5, love: 5, proof: 5, pays: 5, total: 20, rank: 1 }, { skill: "b", good: 3, love: 3, proof: 3, pays: 3, total: 12, rank: 2 }, { skill: "c", good: 1, love: 1, proof: 1, pays: 1, total: 4, rank: 3 }];
  it("merges a shorter list of stored skills into the table and re-ranks; a full or new list replaces it", () => {
    const merged = mergeSkillScores(stored, [row("C", 5, 5, 5, 4)]);
    expect(merged.map((s) => `${s.skill}${s.rank}`).sort()).toEqual(["C2", "a1", "b3"]);
    expect(mergeSkillScores(stored, [row("x", 1, 1, 1, 1), row("y", 2, 2, 2, 2), row("z", 3, 3, 3, 3)]).map((s) => s.skill)).toEqual(["x", "y", "z"]);
    expect(mergeSkillScores(undefined, [row("x", 1, 1, 1, 1)]).map((s) => s.skill)).toEqual(["x"]);
    expect(mergeSkillScores(stored, [row("a", 1, 1, 1, 1), row("b", 1, 1, 1, 1), row("c", 1, 1, 1, 1)]).map((s) => s.total)).toEqual([4, 4, 4]);
  });
});

describe("the Narrative prompt", () => {
  it("hands the triage and the playoff to the portal and never asks the model to pick or write the lead skills", () => {
    const t = COACH_PROMPTS.narrative.text;
    expect(COACH_PROMPTS.narrative.version).toBe(12);
    expect(t).toContain("call open_playoff — never run the pairs or pick the three yourself");
    // v11: the bridge story's four blanks are asked one a turn, each with the shape and an example — prescriptive for a small model.
    expect(t).toContain("Your bridge story will read: I was [X], I did [Y], now I do [Z] because [W]. Four blanks, one at a time.");
    expect(t).toContain("2. \"Y — what did you do there that mattered?");
    expect(t).not.toContain("Ask four things, one at a time: where do they come from");
    // v10: the headline's two blanks are asked with the shape and examples in view — never a bare "who do you help?"
    expect(t).toContain("Your headline will read: I help [who] achieve [outcome] through [competency 1] and [competency 2]. Two blanks to fill.");
    expect(t).toContain("e.g. 'mid-size SaaS companies'");
    expect(t).toContain("The portal then runs the triage and the playoff itself");
    expect(t).toContain("written by the portal's playoff, never by you");
    expect(t).not.toContain("Write jhg.narrative.leadSkills, spelled exactly as in the matrix.");
    expect(t).not.toContain("one pair at a time");
  });
});
