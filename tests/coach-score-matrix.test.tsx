import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ScoreMatrix, { ScoredRows } from "@/components/coach/ScoreMatrix";
import Composer from "@/components/coach/Composer";
import { RUBRICS, rankRows } from "@/lib/engine/coach/rubrics";

// The scoring deck in the transcript (docs/UX_COACH_SCORE_DECK.md; the rubric in docs/UX_COACH_AGENTIC.md §9–§10): one
// card a row — four radio groups of five with the chosen anchor read under each — the fourth tap lands the row in the
// live ranking and the next card takes the slot; Back, Skip for now, a ranked row reopens its card; Send scores locked
// until every row is scored; the scored table as the member's turn with the rubric's cut.

// The draft map is module-level and keyed by the rows (a re-show keeps the draft): each test scores rows of its own.
const pick = async (user: ReturnType<typeof userEvent.setup>, axis: string, n: number) => user.click(within(screen.getByRole("group", { name: axis })).getByRole("radio", { name: String(n) }));
const score = async (user: ReturnType<typeof userEvent.setup>, values: number[]) => { for (const [i, axis] of ["Good at it", "Love it", "Can prove it", "Market pays"].entries()) await pick(user, axis, values[i]); };
const card = () => document.querySelector("[data-card]") as HTMLElement;

describe("ScoreMatrix", () => {
  it("shows one card at a time — four groups of five with the anchor under each — lands a row on the fourth tap, and sends once everything is scored", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<ScoreMatrix kind="skills" items={["Python", "SQL", "Negotiation"]} onSubmit={onSubmit} />);
    expect(screen.getByText("Score your skills · 1–5")).toBeInTheDocument();
    expect(screen.getByText(/One skill at a time/)).toBeInTheDocument();
    // The first card: the name as the hero, four groups, five radios each, the scale's ends under an empty row.
    expect(card()).toHaveTextContent("Python");
    expect(screen.queryByText("SQL")).toBeNull();
    expect(screen.getAllByRole("group")).toHaveLength(4);
    expect(screen.getAllByRole("radio")).toHaveLength(20);
    const good = screen.getByRole("group", { name: "Good at it" });
    expect(good).toHaveTextContent("1 Beginner … 5 Among the best I know");
    expect(screen.getByText("— / 20")).toHaveClass("text-jh-mute");
    const send = screen.getByRole("button", { name: "Send scores" });
    expect(send).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("0 of 3 scored");
    expect(screen.queryByText("Ranked so far")).toBeNull();
    // A tap reads its anchor where the thumb is.
    await pick(user, "Good at it", 4);
    expect(good).toHaveTextContent("4 · Others ask me for it");
    expect(within(good).getByRole("radio", { name: "4" })).toBeChecked();
    await pick(user, "Love it", 5);
    await pick(user, "Can prove it", 5);
    expect(card()).toHaveTextContent("Python");
    // The fourth tap lands the row in the ranking and the next card takes the slot.
    await pick(user, "Market pays", 3);
    expect(screen.getByText("Ranked so far")).toBeInTheDocument();
    const landed = screen.getByRole("button", { name: "Change Python" });
    expect(landed).toHaveTextContent("17");
    expect(landed.closest("li")).toHaveClass("jh-flash");
    expect(card()).toHaveTextContent("SQL");
    expect(screen.getByRole("status")).toHaveTextContent("1 of 3 scored");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    await score(user, [4, 5, 5, 3]);
    expect(card()).toHaveTextContent("Negotiation");
    await score(user, [4, 5, 2, 3]);
    // Nothing left to ask: the slot says so, the ranking holds all three, Send is the one way out.
    expect(card()).toHaveTextContent("All 3 scored");
    expect(screen.getByRole("status")).toHaveTextContent("3 of 3 scored");
    expect(screen.getByRole("button", { name: "Change Negotiation" })).toHaveTextContent("14");
    expect(send).toBeEnabled();
    await user.click(send);
    expect(onSubmit).toHaveBeenCalledWith([
      { item: "Python", values: [4, 5, 5, 3] },
      { item: "SQL", values: [4, 5, 5, 3] },
      { item: "Negotiation", values: [4, 5, 2, 3] },
    ]);
  });

  it("goes back, reopens a ranked row, re-ranks a change in place, and Next keeps a scored card", async () => {
    const user = userEvent.setup();
    render(<ScoreMatrix kind="skills" items={["Python", "SQL", "Go"]} onSubmit={() => undefined} />);
    expect(screen.queryByRole("button", { name: "‹ Back" })).toBeNull();
    await score(user, [4, 4, 4, 4]);
    await score(user, [3, 3, 3, 3]);
    expect(card()).toHaveTextContent("Go");
    // Back shows the previous, scored card with its place and a Next.
    await user.click(screen.getByRole("button", { name: "‹ Back" }));
    expect(card()).toHaveTextContent("SQL");
    expect(card()).toHaveTextContent("#2 of 2 so far");
    expect(screen.getByText("12 / 20")).toHaveClass("font-semibold", "text-jh-ink");
    await user.click(screen.getByRole("button", { name: "Next ›" }));
    expect(card()).toHaveTextContent("Go");
    // A ranked row reopens its card; a change re-ranks without leaving it.
    await user.click(screen.getByRole("button", { name: "Change SQL" }));
    expect(card()).toHaveTextContent("SQL");
    await pick(user, "Good at it", 5);
    await pick(user, "Can prove it", 5);
    expect(card()).toHaveTextContent("SQL");
    expect(card()).toHaveTextContent("#1 of 2 so far");
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("SQL");
    expect(rows[0]).toHaveTextContent("16");
  });

  it("skips a card to the back of the deck — not when it is the last one open", async () => {
    const user = userEvent.setup();
    render(<ScoreMatrix kind="skills" items={["Excel", "Figma", "Jira"]} onSubmit={() => undefined} />);
    await user.click(screen.getByRole("button", { name: "Skip for now" }));
    expect(card()).toHaveTextContent("Figma");
    await score(user, [3, 3, 3, 3]);
    expect(card()).toHaveTextContent("Jira");
    await score(user, [3, 3, 3, 3]);
    expect(card()).toHaveTextContent("Excel");
    expect(screen.queryByRole("button", { name: "Skip for now" })).toBeNull();
  });

  it("draws the cut and names the price of admission once the cut is in play", async () => {
    const user = userEvent.setup();
    render(<ScoreMatrix kind="skills" items={["a", "b", "c", "d", "e", "f", "g", "h"]} onSubmit={() => undefined} />);
    for (let i = 0; i < 6; i++) await score(user, [5 - (i % 3), 3, 3, 3]);
    expect(card()).toHaveTextContent("g");
    expect(card()).toHaveTextContent("Top 6 starts at 12 — f holds the last place.");
    expect(screen.queryByText(/the top 6 go to the playoff/)).toBeNull();
    await score(user, [5, 5, 5, 5]);
    expect(screen.getByText(/the top 6 go to the playoff/)).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")[6].className).toContain("border-t");
  });

  it("takes a typed digit on a group and moves to the next axis", async () => {
    const user = userEvent.setup();
    render(<ScoreMatrix kind="skills" items={["Rust", "Kotlin", "Swift"]} onSubmit={() => undefined} />);
    within(screen.getByRole("group", { name: "Good at it" })).getByRole("radio", { name: "1" }).focus();
    await user.keyboard("4");
    expect(within(screen.getByRole("group", { name: "Good at it" })).getByRole("radio", { name: "4" })).toBeChecked();
    expect(screen.getByRole("group", { name: "Love it" })).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard("5");
    await user.keyboard("3");
    await user.keyboard("2");
    expect(card()).toHaveTextContent("Kotlin");
    expect(screen.getByRole("button", { name: "Change Rust" })).toHaveTextContent("14");
  });

  it("renders the companies rubric with its own anchors and a mute line under the company", async () => {
    const user = userEvent.setup();
    render(<ScoreMatrix kind="companies" items={["Xero", "Halter"]} meta={["Accounting SaaS · +18% FY25", ""]} onSubmit={() => undefined} />);
    expect(screen.getByText("Score your companies · 1–5")).toBeInTheDocument();
    expect(screen.getByText(/One company at a time/)).toBeInTheDocument();
    expect(screen.getByText("Accounting SaaS · +18% FY25")).toBeInTheDocument();
    await pick(user, "Access", 5);
    expect(screen.getByRole("group", { name: "Access" })).toHaveTextContent("5 · Someone I can message today");
  });

  it("expanded, the four axes sit two by two; docked, one under another", () => {
    const { rerender } = render(<ScoreMatrix kind="skills" items={["a", "b", "c"]} onSubmit={() => undefined} wide />);
    expect(document.querySelector("[data-axes]")).toHaveClass("sm:grid-cols-2");
    rerender(<ScoreMatrix kind="skills" items={["a", "b", "c"]} onSubmit={() => undefined} />);
    expect(document.querySelector("[data-axes]")).not.toHaveClass("sm:grid-cols-2");
  });

  it("never cuts the name", () => {
    const long = "Test strategy and planning for regulated multi-vendor programmes";
    render(<ScoreMatrix kind="skills" items={[long, "SQL", "Go"]} onSubmit={() => undefined} />);
    expect(screen.getByText(long)).not.toHaveClass("truncate");
  });

  it("locks while the coach is writing", () => {
    render(<ScoreMatrix kind="skills" items={["a", "b", "c"]} onSubmit={() => undefined} disabled />);
    for (const s of screen.getAllByRole("radio")) expect(s).toBeDisabled();
    expect(screen.getByRole("button", { name: "Send scores" })).toBeDisabled();
  });

  it("shows the scored table ranked, with the four numbers and the total, and marks the rubric's cut", () => {
    const rows = rankRows(Array.from({ length: 8 }, (_, i) => ({ item: `s${i}`, values: [5 - (i % 5), 3, 4, 2] })), RUBRICS.skills);
    render(<ScoredRows kind="skills" rows={rows} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(8);
    expect(items[0]).toHaveTextContent("1");
    expect(items[0]).toHaveTextContent("s0");
    expect(items[0]).toHaveTextContent("5 · 3 · 4 · 2");
    expect(items[0]).toHaveTextContent("14");
    expect(items[6].className).toContain("border-t");
    expect(screen.getByText(/the top 6 go to the playoff/)).toBeInTheDocument();
  });

  it("marks the cut at ten for companies", () => {
    const rows = rankRows(Array.from({ length: 12 }, (_, i) => ({ item: `c${i}`, values: [5 - (i % 5), 3, 4, 2] })), RUBRICS.companies);
    render(<ScoredRows kind="companies" rows={rows} />);
    const items = screen.getAllByRole("listitem");
    expect(items[10].className).toContain("border-t");
    expect(items[6].className).not.toContain("border-t");
    expect(screen.getByText(/ranks 1–10 become your Top 10/)).toBeInTheDocument();
  });

  it("the composer's Send steps down to secondary while a matrix waits", () => {
    const { rerender } = render(<Composer onSend={() => undefined} tone="secondary" />);
    expect(screen.getByRole("button", { name: "Send" })).toHaveClass("btn-secondary");
    rerender(<Composer onSend={() => undefined} />);
    expect(screen.getByRole("button", { name: "Send" })).toHaveClass("btn-primary");
  });
});

// With evidence (docs/UX_COACH_COMPANY_SCORING.md §4): Growth and Access arrive filled with the portal's reasons under the
// name; Interest and Proof are the member's; a changed suggestion goes out as an override; the connections file is asked for
// in the header while none is on file.
import type { CompanyEvidence } from "@/lib/engine/coach/evidence";

describe("ScoreMatrix with evidence", () => {
  const ev = (over: Partial<CompanyEvidence> = {}): CompanyEvidence => ({
    growth: { suggested: 5, why: ["hiring 2 roles for you now — Senior Product Manager (Seek, 2026-11-12)", "Series B NZD 20m (Sep 2026) ›"] },
    access: { suggested: 5, contacts: [{ name: "Jane Doe", position: "Head of Product", connectedOn: "2024" }], more: 2 },
    interest: { suggested: 4, line: "Auckland · scaleup — the type you aim at" },
    proof: { suggested: 4, phrases: ["own the roadmap"], matches: ["Roadmap ownership"], line: "" },
    ...over,
  });
  const quiet = ev({ growth: { suggested: 1, why: ["nothing on file"] }, access: { suggested: 1, contacts: [], more: 0 }, proof: { suggested: 2, phrases: [], matches: [], line: "no postings read — a guess unless you know their problem" } });

  it("pre-fills what the evidence suggests, shows the reasons under the name, counts the rest as the member's, sends overrides", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<ScoreMatrix kind="companies" items={["Halter", "Xero"]} evidence={[ev(), quiet]} suggested={[[5, null, 5, null], [1, null, 1, null]]} connections={{ total: 312, matched: 14 }} onSubmit={onSubmit} />);
    expect(screen.getByText(/312 LinkedIn connections \(14 companies have one\)/)).toBeInTheDocument();
    expect(card()).toHaveTextContent("Halter");
    expect(within(screen.getByRole("group", { name: "Market signal" })).getByRole("radio", { name: "5" })).toBeChecked();
    expect(within(screen.getByRole("group", { name: "Access" })).getByRole("radio", { name: "5" })).toBeChecked();
    for (const radio of within(screen.getByRole("group", { name: "Fit" })).getAllByRole("radio")) expect(radio).not.toBeChecked();
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText(/\+2 more/)).toBeInTheDocument();
    expect(screen.getByText("Roadmap ownership")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add Connections.csv" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("0 of 2 scored");
    await pick(user, "Fit", 4);
    await pick(user, "Proficiency", 3);
    expect(card()).toHaveTextContent("Xero");
    expect(screen.getByText(/no postings read — a guess/)).toBeInTheDocument();
    // Back to change a suggestion: the change rides the row as an override.
    await user.click(screen.getByRole("button", { name: "‹ Back" }));
    await pick(user, "Access", 4);
    await user.click(screen.getByRole("button", { name: "Next ›" }));
    await pick(user, "Fit", 2);
    await pick(user, "Proficiency", 1);
    expect(screen.getByRole("status")).toHaveTextContent("2 of 2 scored");
    await user.click(screen.getByRole("button", { name: "Send scores" }));
    expect(onSubmit).toHaveBeenCalledWith([{ item: "Halter", values: [5, 4, 4, 3], overrides: [{ axis: "access", from: 5 }] }, { item: "Xero", values: [1, 2, 1, 1] }]);
  });

  it("asks for Connections.csv in the header while none is on file", () => {
    const onConnections = vi.fn();
    render(<ScoreMatrix kind="companies" items={["Halter"]} evidence={[quiet]} suggested={[[1, null, 1, null]]} connections={null} onSubmit={() => undefined} onConnections={onConnections} />);
    expect(screen.getByText(/Access is a guess until you add your LinkedIn connections/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Connections.csv" })).toBeInTheDocument();
    expect(screen.getByText(/your coach sees counts, not names/)).toBeInTheDocument();
  });

  it("shows a changed suggestion in the scored table with the portal's number beside it", () => {
    const rows = rankRows([{ item: "Halter", values: [5, 4, 4, 3], overrides: [{ axis: "access", from: 5 }] }, { item: "Xero", values: [1, 2, 1, 1] }], RUBRICS.companies);
    render(<ScoredRows kind="companies" rows={rows} />);
    expect(screen.getByText("1 suggestion changed — the portal's number in brackets.")).toBeInTheDocument();
    expect(screen.getByTitle("was 5")).toHaveTextContent("4 (5)");
  });
});
