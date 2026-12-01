import { describe, it, expect } from "vitest";
import { ENGINE_JOB_AGENT, ENGINE_JOB_LABELS, ENGINE_JOB_TYPES } from "@/lib/engine/keys";
import { CLUSTER_CAPS, asRows, clustersProblem, coverageOf, dealtTitles, levelOf, levelsOf, northStarRole, shapeClusters, topKeepersFor } from "@/lib/engine/coach/script/clusters";
import { ClustersSchema, clustersPayload, clustersPayloadEmpty, clustersResult, clustersTask } from "@/lib/engine/research/clusters";
import { findStep } from "@/lib/engine/coach/script";
import { TRUE_NORTH_SCRIPT as S } from "@/lib/engine/coach/script/true-north";
import type { ProfileFile } from "@/lib/careerops/profile-file";

// The cluster deck's arithmetic and its draft job (docs/UX_COACH_CLUSTER_DECK.md): what is dealt, what the postings say about each
// title, the level a title names, coverage, the North Star role, the one rule before the write — and the draft shaped safe.

const postings = [
  ...Array.from({ length: 5 }, (_, i) => ({ title: "Delivery Lead", url: `https://x.y/dl${i}`, phrases: ["agile delivery", "release management"] })),
  ...Array.from({ length: 4 }, (_, i) => ({ title: "Head of Delivery", url: `https://x.y/hd${i}`, phrases: ["stakeholder management", "agile delivery"] })),
  ...Array.from({ length: 3 }, (_, i) => ({ title: "Senior Programme Manager", url: `https://x.y/pm${i}`, phrases: ["stakeholder management", "change management"] })),
  ...Array.from({ length: 3 }, (_, i) => ({ title: "Scrum Master", url: `https://x.y/sm${i}`, phrases: ["agile delivery"] })),
];
const keepers = ["agile delivery", "release management", "stakeholder management"];
const titles = { target: ["Delivery Lead", "Senior Programme Manager"], analog: ["Head of Delivery"], exclude: ["Scrum Master"] };
const profile: ProfileFile = { version: 1, goal: { city: "Auckland" }, jhg: { trueNorth: { postings, keepers, titles } } };

describe("the cluster deck's arithmetic", () => {
  it("deals target then analog, most-posted first, never an excluded title", () => {
    expect(dealtTitles(titles, postings)).toEqual(["Delivery Lead", "Senior Programme Manager", "Head of Delivery"]);
    expect(dealtTitles(undefined, postings)).toEqual([]);
  });
  it("reads the level a title names, longest match first", () => {
    expect(levelOf("Senior Delivery Lead")).toBe("Senior");
    expect(levelOf("Head of Delivery")).toBe("Head of");
    expect(levelOf("Delivery Lead")).toBe("Lead");
    expect(levelOf("Scrum Master")).toBe("");
    expect(levelsOf(["Delivery Lead", "Head of Delivery", "Senior Delivery Lead", "Lead Engineer"])).toEqual(["Lead", "Head of", "Senior"]);
  });
  it("says which of the member's keepers a title's postings repeat, and how many postings a cluster covers", () => {
    expect(topKeepersFor("Delivery Lead", postings, keepers)).toEqual(["agile delivery", "release management"]);
    expect(topKeepersFor("Senior Programme Manager", postings, keepers)).toEqual(["stakeholder management"]); // change management is not a keeper
    expect(coverageOf(["Delivery Lead", "Head of Delivery"], postings)).toBe(9);
    expect(northStarRole({ titles: ["Delivery Lead"], level: "Senior" })).toBe("Senior Delivery Lead");
    expect(northStarRole({ titles: ["Head of Delivery"], level: "Head of" })).toBe("Head of Delivery");
  });
  it("names the first problem before the write — unplaced, incomplete, no primary — and none when the rule holds", () => {
    const dealt = dealtTitles(titles, postings);
    expect(clustersProblem([], dealt)).toBe("Place your titles first");
    const one = [{ name: "Ship on time", titles: ["Delivery Lead", "Head of Delivery"], axes: ["agile delivery"], buys: "Predictable releases", level: "Lead", fit: "" }];
    expect(clustersProblem(one, dealt)).toBe("Senior Programme Manager is not placed yet");
    const two = [...one, { name: "", titles: ["Senior Programme Manager"], axes: [], buys: "", level: "Senior", fit: "" }];
    expect(clustersProblem(two, dealt)).toBe("A cluster needs a name, its keepers, what the employer buys and a level");
    const named = [one[0], { name: "Fix the process", titles: ["Senior Programme Manager"], axes: ["stakeholder management"], buys: "Order", level: "Senior", fit: "" }];
    expect(clustersProblem(named, dealt)).toBe("Pick your primary");
    expect(clustersProblem(named.map((r) => ({ ...r, fit: "primary" })), dealt)).toBe("Exactly one cluster is primary");
    expect(clustersProblem([{ ...named[0], fit: "primary" }, named[1]], dealt)).toBeNull();
  });
  it("shapes a draft safe: only dealt titles, each once, only the member's keepers, titles most-posted first, exactly one primary", () => {
    const dealt = dealtTitles(titles, postings);
    const rows = shapeClusters([
      { name: "Keep the lights on", titles: ["Scrum Master", "Head of Delivery", "Delivery Lead"], axes: ["agile delivery", "velocity"], buys: "Calm", level: "", fit: "secondary" },
      { name: "Fix the process", titles: ["Senior Programme Manager", "Delivery Lead"], axes: ["Stakeholder Management"], buys: "Order", level: "senior", fit: "secondary" },
      { name: "Empty", titles: ["Scrum Master"], axes: [], buys: "", level: "", fit: "primary" },
    ], dealt, keepers, postings);
    expect(rows.map((r) => r.name)).toEqual(["Keep the lights on", "Fix the process"]); // the excluded-only cluster is gone
    expect(rows[0].titles).toEqual(["Delivery Lead", "Head of Delivery"]); // most-posted first; Scrum Master never dealt
    expect(rows[0].axes).toEqual(["agile delivery"]);
    expect(rows[0].level).toBe("Lead"); // from the titles when the draft gave none
    expect(rows[1].titles).toEqual(["Senior Programme Manager"]); // Delivery Lead was taken
    expect(rows[1].axes).toEqual(["stakeholder management"]); // the member's casing
    expect(rows[1].level).toBe("Senior");
    expect(rows.filter((r) => r.fit === "primary").map((r) => r.name)).toEqual(["Keep the lights on"]); // no valid primary: the widest coverage
    expect(asRows("nope")).toEqual([]);
    expect(CLUSTER_CAPS.recommended).toBe(3);
  });
});

describe("the clusters draft job", () => {
  it("is a job type on the researcher agent, and the step's job", () => {
    expect(ENGINE_JOB_TYPES).toContain("clusters");
    expect(ENGINE_JOB_AGENT.clusters).toBe("researcher");
    expect(ENGINE_JOB_LABELS.clusters).toBe("Grouping your titles");
    const step = findStep(S, "clusters")!;
    expect(step.job?.type).toBe("clusters");
    expect(step.kind).toBeUndefined(); // a fields step with a draft, not a job step
  });
  it("briefs the model from the stored titles, counts, levels and keepers — and nothing else", () => {
    const p = clustersPayload(profile);
    expect(p.titles.map((t) => t.title)).toEqual(["Delivery Lead", "Senior Programme Manager", "Head of Delivery"]);
    expect(p.titles[0]).toEqual({ title: "Delivery Lead", count: 5, level: "Lead", keepers: ["agile delivery", "release management"] });
    expect(p.keepers).toEqual(keepers);
    expect(clustersPayloadEmpty(p)).toBe(false);
    expect(clustersPayloadEmpty(clustersPayload({ version: 1 }))).toBe(true);
    const task = clustersTask(p);
    expect(task).toContain("- Delivery Lead · 5 postings · level: Lead · keepers: agile delivery, release management");
    expect(task).toContain("Group every title into 2–3 clusters");
  });
  it("parses the answer and shapes it for the deck, with a status line", () => {
    const answer = ClustersSchema.parse({ clusters: [
      { name: "Ship on time", titles: ["Delivery Lead", "Head of Delivery"], axes: ["agile delivery", "release management"], buys: "Predictable releases", level: "Lead", fit: "primary" },
      { name: "Fix the process", titles: ["Senior Programme Manager", "Scrum Master"], axes: ["stakeholder management"], buys: "Order", level: "Senior", fit: "secondary" },
    ] });
    const r = clustersResult(answer, profile);
    expect(r.count).toBe(2);
    expect(r.unplaced).toEqual([]);
    expect(r.clusters[1].titles).toEqual(["Senior Programme Manager"]);
    expect(r.summary).toBe("Grouped 3 of 3 titles into 2 clusters: Ship on time (primary) · Fix the process.");
    const thin = clustersResult({ clusters: [{ name: "Ship on time", titles: ["Delivery Lead"], axes: [], buys: "", level: "", fit: "primary" }] }, profile);
    expect(thin.unplaced).toEqual(["Senior Programme Manager", "Head of Delivery"]);
    expect(thin.summary).toContain("2 left for the member to place");
  });
  it("the step writes the shaped rows whole and reads them back; its summary names the primary and the North Star role", () => {
    const step = findStep(S, "clusters")!;
    const rows = [{ name: "Ship on time", titles: ["Head of Delivery", "Delivery Lead"], axes: ["agile delivery"], buys: "Predictable releases", level: "Lead", fit: "primary" }, { name: "Fix the process", titles: ["Senior Programme Manager"], axes: ["stakeholder management"], buys: "Order", level: "Senior", fit: "secondary" }];
    const patch = step.patch({ clusters: rows }, profile) as { jhg: { trueNorth: { clusters: typeof rows } } };
    expect(patch.jhg.trueNorth.clusters[0].titles).toEqual(["Delivery Lead", "Head of Delivery"]); // most-posted first on the write
    expect(step.summary({ clusters: rows })).toBe("Ship on time (primary) · Fix the process — North Star role: Lead Head of Delivery");
    const stored: ProfileFile = { ...profile, jhg: { trueNorth: { ...profile.jhg!.trueNorth, clusters: patch.jhg.trueNorth.clusters } } };
    expect(step.done(stored, { jobs: [] })).toBe(true);
    expect(asRows(step.read(stored).clusters).map((r) => r.name)).toEqual(["Ship on time", "Fix the process"]);
    expect(step.available!(profile, { jobs: [] })).toBe(true);
    expect(step.available!({ version: 1, jhg: { trueNorth: { postings } } }, { jobs: [] })).toBe(false); // titles first
  });
});
