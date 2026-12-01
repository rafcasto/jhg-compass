import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import StepSlot from "@/components/coach/StepSlot";
import { findStep, type JobLike } from "@/lib/engine/coach/script";
import { TRUE_NORTH_SCRIPT as S } from "@/lib/engine/coach/script/true-north";
import type { ProfileFile } from "@/lib/careerops/profile-file";

vi.mock("@/lib/firestore/db", () => ({ paths: { engineJob: (uid: string, id: string) => `users/${uid}/engineJobs/${id}` }, useLiveDoc: () => ({ data: null, loading: false }) }));
vi.mock("@/lib/firebase/client", () => ({ auth: { currentUser: { getIdToken: async () => "tok" } } }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

// The cluster deck (docs/UX_COACH_CLUSTER_DECK.md): the draft seeds, deck A places one title a card into Your role map, deck B
// names each cluster, deck C picks the primary and the statement fills in; Continue is StepSlot's one red, locked until the rule holds.

const postings = [
  ...Array.from({ length: 5 }, (_, i) => ({ title: "Delivery Lead", url: `https://x.y/dl${i}`, phrases: ["agile delivery", "release management"] })),
  ...Array.from({ length: 4 }, (_, i) => ({ title: "Head of Delivery", url: `https://x.y/hd${i}`, phrases: ["stakeholder management", "agile delivery"] })),
  ...Array.from({ length: 3 }, (_, i) => ({ title: "Senior Programme Manager", url: `https://x.y/pm${i}`, phrases: ["stakeholder management"] })),
];
const keepers = ["agile delivery", "release management", "stakeholder management"];
const profile: ProfileFile = { version: 1, goal: { city: "Auckland" }, jhg: { trueNorth: { postings, keepers, titles: { target: ["Delivery Lead", "Senior Programme Manager"], analog: ["Head of Delivery"], exclude: ["Scrum Master"] } } } };
const step = findStep(S, "clusters")!;
const draft: JobLike = { id: "j1", type: "clusters", status: "done", result: { clusters: [
  { name: "Ship on time", titles: ["Delivery Lead", "Head of Delivery"], axes: ["agile delivery", "release management"], buys: "Predictable releases", level: "Lead", fit: "primary" },
  { name: "Fix the process", titles: ["Senior Programme Manager"], axes: ["stakeholder management"], buys: "Order in a programme", level: "Senior", fit: "secondary" },
] } };
const card = () => document.querySelector("[data-card]") as HTMLElement;

describe("ClusterDeck", () => {
  it("starts the draft once as it opens, shows the wait, and offers to go without it", async () => {
    const onStartJob = vi.fn();
    const user = userEvent.setup();
    render(<StepSlot step={step} profile={profile} onSubmit={() => undefined} onStartJob={onStartJob} />);
    expect(onStartJob).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("Grouping your titles");
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    // The job failed: say so, Try again, or go by hand — deck A opens empty with New › as the only segment.
    const failed: JobLike = { id: "j0", type: "clusters", status: "failed", error: "no answer" };
    render(<StepSlot step={step} profile={profile} job={failed} onSubmit={() => undefined} onStartJob={onStartJob} />);
    expect(screen.getAllByRole("status").at(-1)).toHaveTextContent("The grouping did not come back — no answer.");
    await user.click(screen.getByRole("button", { name: "Start without a draft" }));
    expect(card()).toHaveTextContent("Delivery Lead");
    expect(card()).toHaveTextContent("No suggestion yet");
    expect(screen.getByRole("button", { name: "New ›" })).toBeInTheDocument();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });

  it("walks the seeded deck: A places with Next › or a tap, B names, C picks the primary and the statement fills in — then Continue writes the rows", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<StepSlot step={step} profile={profile} job={draft} onSubmit={onSubmit} />);
    // Deck A, first card: the title, its count, the keepers its postings repeat, a segment per cluster, the suggestion kept.
    expect(card()).toHaveAttribute("data-deck", "A");
    expect(card()).toHaveTextContent("Delivery Lead");
    expect(card()).toHaveTextContent("in 5 postings");
    expect(card().querySelector("[data-evidence]")).toHaveTextContent("agile delivery · release management");
    expect(within(card()).getByRole("radio", { name: "Ship on time" })).toBeChecked();
    expect(card().querySelector("[data-anchor]")).toHaveTextContent("Ship on time · 9 of 12 postings");
    expect(within(card()).getByRole("radio", { name: "Ship on time" }).closest("label")).toHaveTextContent("9 of 12"); // a full name a row, never a truncated segment
    expect(screen.getByText("Your role map")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("3 of 3 placed");
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled(); // the seed holds the rule (placed · complete · one primary): Continue follows the rule, not the walk — accepting the whole grouping is one tap
    // Next keeps the card as it is; the second card is the next most-posted target.
    await user.click(screen.getByRole("button", { name: "Next ›" }));
    expect(card()).toHaveTextContent("Senior Programme Manager");
    // Move it: the tap re-places it into Ship on time, Fix the process empties and goes; the landed title flashes in the role map.
    await user.click(within(card()).getByRole("radio", { name: "Ship on time" }));
    expect(screen.queryByText("Fix the process")).toBeNull();
    expect(screen.getByRole("button", { name: "Change Senior Programme Manager" }).closest("li")).toHaveClass("jh-flash");
    expect(card().querySelector("[data-anchor]")).toHaveTextContent("Ship on time · 12 of 12 postings");
    // New ›: a cluster of its own, named by the problem; Enter adds it.
    await user.click(screen.getByRole("button", { name: "New ›" }));
    await user.type(screen.getByLabelText("What is the employer hiring to solve?"), "Fix a programme that lost its way{Enter}");
    expect(within(card()).getByRole("radio", { name: "Fix a programme that lost its way" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Next ›" }));
    expect(card()).toHaveTextContent("Head of Delivery");
    await user.click(screen.getByRole("button", { name: "Next ›" }));
    // Deck B, first cluster: seeded fields; Next walks to the second, which needs its keepers and buys.
    expect(card()).toHaveAttribute("data-deck", "B");
    expect(screen.getByLabelText("Name — the problem, not a title")).toHaveValue("Ship on time");
    expect(screen.getByRole("button", { name: "agile delivery" })).toHaveAttribute("aria-pressed", "true");
    expect(within(screen.getByRole("group", { name: "Level" })).getByRole("radio", { name: "Lead" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Next ›" }));
    expect(screen.getByLabelText("Name — the problem, not a title")).toHaveValue("Fix a programme that lost its way");
    expect(screen.getByRole("status")).toHaveTextContent("1 of 2 named");
    expect(screen.queryByRole("button", { name: "Next ›" })).toBeNull(); // incomplete: no Next
    await user.click(screen.getByRole("button", { name: "stakeholder management" }));
    await user.type(screen.getByLabelText("What the employer buys"), "Order and a plan people believe");
    expect(within(screen.getByRole("group", { name: "Level" })).getByRole("radio", { name: "Senior" })).toBeChecked(); // from the title
    await user.click(screen.getByRole("button", { name: "Next ›" }));
    // Deck C: the clusters ranked by coverage as radios, the statement with the role in bold; the seeded primary holds.
    expect(card()).toHaveAttribute("data-deck", "C");
    const statement = card().querySelector("[data-statement]")!;
    expect(statement).toHaveTextContent("In 60 days, I'm working as Lead Delivery Lead");
    expect(statement.querySelector("strong")).toHaveTextContent("Lead Delivery Lead");
    await user.click(screen.getByRole("radio", { name: "Fix a programme that lost its way" }));
    expect(statement).toHaveTextContent("working as Senior Programme Manager");
    const go = screen.getByRole("button", { name: "Continue" });
    expect(go).toBeEnabled();
    await user.click(go);
    const rows = onSubmit.mock.calls[0][0].clusters as { name: string; titles: string[]; fit: string; axes: string[] }[];
    expect(rows.map((r) => [r.name, r.fit])).toEqual([["Ship on time", "secondary"], ["Fix a programme that lost its way", "primary"]]);
    expect(rows[0].titles).toEqual(["Delivery Lead", "Head of Delivery"]);
    expect(rows[1].axes).toEqual(["stakeholder management"]);
  });

  it("reopened with stored clusters, opens on the primary; Back steps into B then A", async () => {
    const user = userEvent.setup();
    const stored: ProfileFile = { ...profile, jhg: { trueNorth: { ...profile.jhg!.trueNorth, clusters: (draft.result as { clusters: unknown[] }).clusters as never } } };
    render(<StepSlot step={step} profile={stored} reopened onSubmit={() => undefined} />);
    expect(card()).toHaveAttribute("data-deck", "C");
    expect(screen.getByRole("radio", { name: "Ship on time" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "‹ Back" }));
    expect(card()).toHaveAttribute("data-deck", "B");
    expect(screen.getByLabelText("Name — the problem, not a title")).toHaveValue("Fix the process");
    await user.click(screen.getByRole("button", { name: "‹ Back" }));
    await user.click(screen.getByRole("button", { name: "‹ Back" }));
    expect(card()).toHaveAttribute("data-deck", "A");
    expect(card()).toHaveTextContent("Head of Delivery");
  });
});
