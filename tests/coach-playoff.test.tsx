import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Playoff, { PlayedRows } from "@/components/coach/Playoff";
import { RUBRICS, rankRows } from "@/lib/engine/coach/rubrics";
import { PLAYOFF_QUESTION, parsePlayed, triageCards, type PlayoffNote } from "@/lib/engine/coach/playoff";

// Triage and the playoff in the panel (docs/UX_COACH_PLAYOFF.md): the ranking and the seats live above one card; a flag's
// card takes one answer (a line where it asks for one), the fourth seat decision opens the pairs, a pair is one tap, the
// three are confirmed with the one red; Back undoes the last decision; 1 / 2 pick on a two-answer card.

const S = RUBRICS.skills;
const row = (item: string, ...values: number[]) => ({ item, values });
const rows = rankRows([
  row("Release", 5, 5, 1, 5), row("Comms", 4, 4, 3, 4), row("SQL", 4, 3, 4, 3), row("Python", 3, 3, 4, 3), row("Teaching", 4, 5, 3, 1), row("Figma", 3, 3, 3, 3),
  row("Excel", 3, 2, 3, 2), row("Jira", 3, 2, 2, 2), row("Go", 2, 3, 2, 2), row("Rust", 2, 2, 2, 2), row("Sales", 2, 2, 1, 3), row("Writing", 2, 2, 2, 1), row("Design", 1, 3, 1, 1), row("Ops", 1, 1, 2, 1), row("Legal", 1, 1, 1, 1),
], S);
const note: PlayoffNote = { kind: "skills", cards: triageCards(rows), rows };
const card = () => document.querySelector("[data-card]") as HTMLElement;
const seats = () => Array.from(document.querySelectorAll("[data-seats] li")).map((li) => `${li.textContent?.replace(/^\d+/, "").trim()}`);

describe("Playoff", () => {
  it("asks the flags one card at a time, refills the seats as a skill sits out, runs the three pairs, and sends once", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<Playoff note={note} onSubmit={onSubmit} />);
    expect(screen.getByText("The playoff · 6 seats, 3 go through")).toBeInTheDocument();
    expect(screen.getByText(/The portal's flags first/)).toBeInTheDocument();
    expect(screen.getByText("Ranked")).toBeInTheDocument();
    expect(seats()).toEqual(["Release", "Comms", "SQL", "Python", "Teaching", "Figma"]);
    // Flag 1: Release, unproven — the number opens one field; Enter sends it.
    expect(card()).toHaveTextContent("Release is in your top 6 with nothing to show yet.");
    expect(screen.getByRole("status")).toHaveTextContent("Flag 1 of 2");
    expect(screen.queryByRole("button", { name: "‹ Back" })).toBeNull();
    await user.click(screen.getByRole("button", { name: /Here's the number/ }));
    const field = screen.getByLabelText("The result, with its number");
    expect(field).toHaveFocus();
    await user.type(field, "6 weeks → 2{Enter}");
    // The ranking shows the raised Prove; flag 2 is Teaching.
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Release");
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("19");
    expect(card()).toHaveTextContent("Teaching — you'd do it unpaid");
    expect(screen.getByRole("status")).toHaveTextContent("Flag 2 of 2");
    await user.click(screen.getByRole("button", { name: /Agreed — a passion/ }));
    // Teaching sits out, still ranked; Excel takes the sixth seat; the pairs open.
    const teaching = screen.getAllByRole("listitem").find((li) => li.textContent?.includes("Teaching") && li.getAttribute("data-out"));
    expect(teaching).toBeTruthy();
    expect(teaching).toHaveTextContent("sits out");
    expect(seats()).toEqual(["Releaseup now", "Comms", "SQL", "Python", "Figma", "Excelup now"]);
    expect(card()).toHaveTextContent(PLAYOFF_QUESTION);
    expect(screen.getByRole("status")).toHaveTextContent("Pair 1 of 3");
    expect(screen.getByRole("button", { name: /^Release —/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Excel —/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Release —/ }));
    expect(seats()).toEqual(["Releasethrough", "Commsup now", "SQL", "Python", "Figmaup now", "Excelout"]);
    // Pair 2 by key; Back undoes it; then by tap.
    expect(screen.getByRole("status")).toHaveTextContent("Pair 2 of 3");
    expect(screen.getByRole("button", { name: /^Comms —/ })).toBeInTheDocument();
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("2");
    expect(screen.getByRole("status")).toHaveTextContent("Pair 3 of 3");
    expect(seats()).toContain("Figmathrough");
    await user.click(screen.getByRole("button", { name: "‹ Back" }));
    expect(screen.getByRole("status")).toHaveTextContent("Pair 2 of 3");
    await user.click(screen.getByRole("button", { name: /^Comms —/ }));
    await user.click(screen.getByRole("button", { name: /^SQL —/ }));
    // The three, confirmed with the one red.
    expect(card()).toHaveTextContent("Your three — Release · Comms · SQL.");
    expect(seats()).toEqual(["Releasethrough", "Commsthrough", "SQLthrough", "Pythonout", "Figmaout", "Excelout"]);
    const send = screen.getByRole("button", { name: "These are my three" });
    expect(send).toHaveClass("btn-primary");
    await user.click(send);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const sent = onSubmit.mock.calls[0][0];
    expect(sent.answers).toEqual([{ id: "unproven:Release", choice: "number", text: "6 weeks → 2" }, { id: "loved_not_paid:Teaching", choice: "passion" }]);
    expect(sent.picks).toEqual([{ pair: ["Release", "Excel"], winner: "Release" }, { pair: ["Comms", "Figma"], winner: "Comms" }, { pair: ["SQL", "Python"], winner: "SQL" }]);
    // What the panel sends is what the route accepts.
    const parsed = parsePlayed(sent, note);
    expect(parsed.ok && parsed.played.lead).toEqual(["Release", "Comms", "SQL"]);
  });

  it("goes straight to the pairs when there are no flags, and takes the three with no pair when there are three seats", () => {
    const clean = rankRows([row("a", 5, 5, 5, 5), row("b", 4, 4, 4, 4), row("c", 3, 3, 4, 3), row("d", 3, 3, 3, 2), row("e", 2, 3, 3, 2)], S);
    const { unmount } = render(<Playoff note={{ kind: "skills", cards: [], rows: clean }} onSubmit={() => undefined} />);
    expect(screen.getByText(/No flags: the scores separate/)).toBeInTheDocument();
    expect(screen.getByText("The playoff · 5 seats, 3 go through")).toBeInTheDocument();
    expect(card()).toHaveTextContent(PLAYOFF_QUESTION);
    expect(screen.getByRole("status")).toHaveTextContent("Pair 1 of 2");
    unmount();
    render(<Playoff note={{ kind: "skills", cards: [], rows: clean.slice(0, 3) }} onSubmit={() => undefined} />);
    expect(card()).toHaveTextContent("Your three — a · b · c.");
    expect(screen.getByRole("button", { name: "These are my three" })).toBeEnabled();
  });

  it("the whole-set card takes exactly three rows", async () => {
    const user = userEvent.setup();
    const flat = rankRows(Array.from({ length: 8 }, (_, i) => row(`S${i}`, 5, 5, i < 6 ? 5 : 4, i < 7 ? 4 : 3)), S);
    render(<Playoff note={{ kind: "skills", cards: triageCards(flat), rows: flat }} onSubmit={() => undefined} />);
    expect(card()).toHaveTextContent("Which three would you drop first?");
    const go = screen.getByRole("button", { name: "They sit out" });
    expect(go).toBeDisabled();
    const group = screen.getByRole("group", { name: "Which sit out" });
    for (const n of ["S7", "S6", "S5"]) await user.click(within(group).getByLabelText(new RegExp(`^${n}`)));
    expect(within(group).getByLabelText(/^S4/)).toBeDisabled(); // three is the cap
    expect(go).toBeEnabled();
    await user.click(go);
    expect(seats()).toEqual(["S0up now", "S1", "S2", "S3", "S4up now"]);
    expect(card()).toHaveTextContent(PLAYOFF_QUESTION);
  });

  it("locks while the coach is writing", () => {
    render(<Playoff note={note} onSubmit={() => undefined} disabled />);
    for (const b of within(card()).getAllByRole("button")) expect(b).toBeDisabled();
  });

  it("renders the record as the member's turn — one line a decision, a pair, then the three", () => {
    const played = { kind: "skills" as const, answers: [{ id: "unproven:Release", choice: "out" }, { id: "loved_not_paid:Teaching", choice: "market", text: "fintech L&D" }], picks: [{ pair: ["Comms", "Figma"] as [string, string], winner: "Figma" }], lead: ["SQL", "Python", "Figma"], rows };
    render(<PlayedRows note={note} played={played} />);
    expect(screen.getByText("Triage and playoff")).toBeInTheDocument();
    expect(screen.getByText("Release — sits out, no number yet")).toBeInTheDocument();
    expect(screen.getByText("Teaching — kept in; the market: “fintech L&D”")).toBeInTheDocument();
    expect(screen.getByText("Figma over Comms")).toBeInTheDocument();
    expect(screen.getByText(/SQL · Python · Figma/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Run the playoff again ›" })).toBeNull();
  });

  it("offers the playoff again on the record when asked to", async () => {
    const onAgain = vi.fn();
    const played = { kind: "skills" as const, answers: [], picks: [], lead: ["SQL", "Python", "Figma"], rows };
    render(<PlayedRows note={note} played={played} onAgain={onAgain} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Run the playoff again ›" }));
    expect(onAgain).toHaveBeenCalledTimes(1);
  });
});
