import { describe, it, expect } from "vitest";
import { ENGINE_JOB_AGENT, ENGINE_JOB_LABELS, ENGINE_JOB_TYPES } from "@/lib/engine/keys";
import { INDUSTRIES_TARGET, IndustriesSchema, industriesPayload, industriesPayloadEmpty, industriesSummary, industriesTask, toProfileIndustries } from "@/lib/engine/research/industries";
import { keepSourcedSubSectors } from "@/lib/engine/coach/industries-merge";
import { COACH_RESEARCH, runResearchTool } from "@/lib/engine/coach/tools";
import { researchDue } from "@/lib/engine/coach/research-due";
import { storedNote } from "@/lib/engine/coach/state-note";
import { COACH_PROMPTS } from "@/lib/engine/coach/prompts";
import { INDUSTRIES_PROMPT } from "@/lib/engine/prompts/industries";
import type { ProfileFile } from "@/lib/careerops/profile-file";
import type { JhgBlock } from "@/lib/careerops/types";

// True North Part C as a job (docs/SEARCH_TO_API_ASSESSMENT_2026-11-17.md §2 rows 3–4, §4 PR 4): the coach spent its five
// searches a turn finding a ranking page and told the member it had hit its limit — the industries are the portal's now.

const clusters = [{ name: "Ship on time", titles: ["Delivery Lead", "Head of Delivery"], axes: ["agile delivery"], buys: "Predictable releases", level: "Lead", fit: "primary" }, { name: "Fix the process", titles: ["Programme Manager"], axes: [], buys: "Order", level: "Senior", fit: "secondary" }];
const profile: ProfileFile = { version: 1, goal: { city: "Auckland, New Zealand" }, jhg: { trueNorth: { keepers: ["agile delivery", "release management"], titles: { target: ["Delivery Lead"] }, clusters } } };

describe("the industries job", () => {
  it("is a job type on the researcher agent that Coach 2 may start, with sources[] for what the member trusts", () => {
    expect(ENGINE_JOB_TYPES).toContain("industries");
    expect(ENGINE_JOB_AGENT.industries).toBe("researcher");
    expect(ENGINE_JOB_LABELS.industries).toBe("Researching industries");
    expect(COACH_RESEARCH.trueNorth).toEqual(["postings", "industries"]);
    const tool = runResearchTool("trueNorth")!;
    expect((tool.input_schema.properties.kind as { enum: string[] }).enum).toEqual(["postings", "industries"]);
    expect(tool.input_schema.properties).toHaveProperty("sources");
  });

  it("researches from the primary cluster's problem, its titles and the region; the member's sources ride the hints", () => {
    const p = industriesPayload(profile, { sources: ["Infometrics regional report"] });
    expect(p).toMatchObject({ region: "Auckland, New Zealand", problem: "Ship on time", buys: "Predictable releases", titles: ["Delivery Lead", "Head of Delivery"], keepers: ["agile delivery", "release management"], sources: ["Infometrics regional report"], stored: [], portal: "jobhacking" });
    expect(industriesPayloadEmpty(p)).toBe(false);
    expect(industriesPayloadEmpty(industriesPayload({ version: 1 }))).toBe(true); // no region
    const task = industriesTask(p, "2026-12-01");
    expect(task).toContain("Region: Auckland, New Zealand.");
    expect(task).toContain("The problem the member is hired to solve: Ship on time — what the employer buys: Predictable releases.");
    expect(task).toContain("Sources the member trusts — use these first: Infometrics regional report.");
    expect(task).toContain(`Return up to ${INDUSTRIES_TARGET.propose} industries`);
    expect(INDUSTRIES_PROMPT).toContain("A company ranking (a Fast 50) proves a company grows, not an industry");
  });

  it("keeps a number only behind a link code opened, keeps the sub-sector's name without one, drops an industry with no sub-sector, never repeats a confirmed one", () => {
    const answer = IndustriesSchema.parse({ industries: [
      { name: "Logistics software", why: "ships on time", subSectors: [{ name: "Fleet SaaS", growthSignal: "+18% 2024–25", source: "https://stats.example/fleet", outlook: "sunrise" }, { name: "Last-mile", growthSignal: "+9% 2025", source: "https://dead.example/x", outlook: "sunrise" }] },
      { name: "Construction tech", why: "programmes", subSectors: [{ name: "Field apps", growthSignal: "", source: "", outlook: "" }] },
      { name: "Nothing", why: "", subSectors: [] },
      { name: "Health IT", why: "already confirmed", subSectors: [{ name: "Patient systems", growthSignal: "+5%", source: "https://moh.example/p", outlook: "sunrise" }] },
    ], note: "Stats NZ answered; MBIE thin" });
    const stored = [{ name: "Health IT", subSectors: [{ name: "Patient systems", growthSignal: "+4% 2024", source: "https://moh.example/old", outlook: "sunrise", confirmed: "Y" }, { name: "Dropped", growthSignal: "", source: "", outlook: "", confirmed: "" }] }];
    const rows = toProfileIndustries(answer, new Set(["https://stats.example/fleet"]), stored);
    expect(rows.map((r) => r.name)).toEqual(["Health IT", "Logistics software", "Construction tech"]);
    expect(rows[0].subSectors).toEqual([{ name: "Patient systems", growthSignal: "+4% 2024", source: "https://moh.example/old", outlook: "sunrise", confirmed: "Y" }]); // the confirmed row, as it was
    expect(rows[1].subSectors).toEqual([
      { name: "Fleet SaaS", growthSignal: "+18% 2024–25", source: "https://stats.example/fleet", outlook: "sunrise", confirmed: "" },
      { name: "Last-mile", growthSignal: "", source: "", outlook: "", confirmed: "" }, // the link did not open: the name stays, the number goes
    ]);
    expect(rows[2].subSectors).toEqual([{ name: "Field apps", growthSignal: "", source: "", outlook: "", confirmed: "" }]);
    const summary = industriesSummary(rows, "Stats NZ answered; MBIE thin");
    expect(summary).toContain("3 industries on the page, 2 sub-sectors with an opened source. Ask the member which two or three to keep");
    expect(summary).toContain("1. Health IT (confirmed)");
    expect(summary).toContain("   - Fleet SaaS: +18% 2024–25 · sunrise · https://stats.example/fleet");
    expect(summary).toContain("   - Last-mile: no number found");
    expect(summary).toContain("Coverage: Stats NZ answered; MBIE thin");
    expect(industriesSummary([], "")).toContain("No industry came back");
  });

  it("under the coach's write a stored sourced sub-sector keeps its number and link — the model may only choose, order and confirm", () => {
    const stored = [{ name: "Logistics software", subSectors: [{ name: "Fleet SaaS", growthSignal: "+18% 2024–25", source: "https://stats.example/fleet", outlook: "sunrise", confirmed: "" }, { name: "Last-mile", growthSignal: "", source: "", outlook: "", confirmed: "" }] }, { name: "Construction tech", subSectors: [{ name: "Field apps", growthSignal: "", source: "", outlook: "", confirmed: "" }] }];
    const written = keepSourcedSubSectors([
      { name: "logistics software", subSectors: [{ name: "Fleet SaaS", growthSignal: "18 percent", source: "https://stats.example/flee", outlook: "sunset", confirmed: "Y" }, { name: "Last-mile", growthSignal: "+9%", source: "https://member.example/src", outlook: "sunrise", confirmed: "Y" }] },
    ], stored);
    expect(written[0].subSectors![0]).toEqual({ name: "Fleet SaaS", growthSignal: "+18% 2024–25", source: "https://stats.example/fleet", outlook: "sunrise", confirmed: "Y" }); // the job's facts, the member's confirm
    expect(written[0].subSectors![1]).toEqual({ name: "Last-mile", growthSignal: "+9%", source: "https://member.example/src", outlook: "sunrise", confirmed: "Y" }); // no stored source: the write stands (the member's own)
  });

  it("is named by the operator every turn until it has run, after the postings and once the clusters are stored", () => {
    const postings = Array.from({ length: 15 }, () => ({ title: "PM" }));
    const jhg = (extra: object): JhgBlock => ({ trueNorth: { boundaries: { currency: "NZD" }, postings, ...extra } } as JhgBlock);
    expect(researchDue("trueNorth", jhg({}), [], 1000)).toBeNull(); // no clusters yet — the conversation's own step
    const d = researchDue("trueNorth", jhg({ clusters }), [], 1000);
    expect(d?.kind).toBe("industries");
    expect(d?.line).toContain('run_research with kind "industries"');
    expect(d?.line).toContain("running out of searches");
    expect(researchDue("trueNorth", jhg({ clusters }), [{ type: "industries", status: "running" }], 1000)).toBeNull();
    expect(researchDue("trueNorth", jhg({ clusters }), [{ type: "industries", status: "done", createdAt: 1500, result: { count: 3, sourced: 2 } }], 1000)?.line).toContain("came through run_research");
    expect(researchDue("trueNorth", jhg({ clusters, industries: [{ name: "X", subSectors: [{ name: "Y", source: "https://a.b/c" }] }] }), [], 1000)).toBeNull();
    // The state note says the same: Part C is the job, then the member's pick, then the company type.
    expect(storedNote("trueNorth", jhg({ keepers: ["k"], titles: { target: ["PM"] }, clusters }))).toContain('call run_research with kind "industries"');
    expect(storedNote("trueNorth", jhg({ keepers: ["k"], titles: { target: ["PM"] }, clusters, industries: [{ name: "X", subSectors: [{ name: "Y", source: "https://a.b/c", confirmed: "" }] }] }))).toContain("ask the member which two or three to keep");
    expect(storedNote("trueNorth", jhg({ keepers: ["k"], titles: { target: ["PM"] }, clusters, industries: [{ name: "X", subSectors: [{ name: "Y", source: "https://a.b/c", confirmed: "Y" }] }] }))).toContain("Next: the company type");
    expect(COACH_PROMPTS.trueNorth.version).toBe(8);
    expect(COACH_PROMPTS.trueNorth.text).toContain('call run_research with kind "industries"');
    expect(COACH_PROMPTS.trueNorth.text).not.toContain("Search for industries growing");
  });
});
