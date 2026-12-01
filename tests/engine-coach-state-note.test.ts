import { describe, it, expect } from "vitest";
import { storedNote } from "@/lib/engine/coach/state-note";
import { contextNote } from "@/lib/engine/coach/turn";
import type { JhgBlock } from "@/lib/careerops/types";

// The operator says what the page holds, every turn (CLAUDE.md): the first message's YAML is a snapshot, and a conversation that
// began before the scripted steps landed their keys asked the member to re-upload a file — the dead end of 2026-12-01.

const postings = Array.from({ length: 15 }, (_, i) => ({ title: i % 2 ? "Delivery Lead" : "Head of Delivery", url: `https://x.y/${i}` }));

describe("storedNote", () => {
  it("is True North's only, and says the steps come first while keepers or titles are missing", () => {
    expect(storedNote("narrative", undefined)).toBeNull();
    const n = storedNote("trueNorth", { trueNorth: { postings } } as JhgBlock)!;
    expect(n).toContain("postings: 15");
    expect(n).toContain("keepers: none yet");
    expect(n).toContain("titles — target: none yet; analog: none yet; exclude: none yet");
    expect(n).toContain("Next: the steps in this panel ask for");
    expect(n).toContain("never ask the member to upload, re-upload");
  });

  it("lists the keepers and titles as stored and points at the clusters next, then industries, company type, hand-over", () => {
    const tn = { postings, keepers: ["agile delivery", "release management", "stakeholder management"], titles: { target: ["Delivery Lead"], analog: ["Head of Delivery"], exclude: ["Scrum Master"] } };
    const n1 = storedNote("trueNorth", { trueNorth: tn } as JhgBlock)!;
    expect(n1).toContain("keepers: agile delivery · release management · stakeholder management");
    expect(n1).toContain("titles — target: Delivery Lead; analog: Head of Delivery; exclude: Scrum Master");
    expect(n1).toContain("clusters: none yet");
    expect(n1).toContain("Next: Part B · clusters");
    const clusters = [{ name: "Ship on time", titles: ["Delivery Lead"], axes: ["agile delivery"], buys: "Predictable releases", level: "Senior", fit: "primary" as const }, { name: "Fix the process", titles: ["Head of Delivery"], axes: ["release management"], buys: "Order", level: "Lead", fit: "secondary" as const }];
    const n2 = storedNote("trueNorth", { trueNorth: { ...tn, clusters } } as JhgBlock)!;
    expect(n2).toContain("clusters: Ship on time (primary) · Fix the process");
    expect(n2).toContain("Next: Part C · industries");
    const unconfirmed = [{ name: "Logistics software", subSectors: [{ name: "Fleet SaaS", source: "https://a.b/c", confirmed: "" }] }];
    expect(storedNote("trueNorth", { trueNorth: { ...tn, clusters, industries: unconfirmed } } as JhgBlock)).toContain("ask the member which two or three to keep"); // the job landed; the pick is the member's
    const industries = [{ name: "Logistics software", subSectors: [{ name: "Fleet SaaS", source: "https://a.b/c", confirmed: "Y" }] }];
    expect(storedNote("trueNorth", { trueNorth: { ...tn, clusters, industries } } as JhgBlock)).toContain("Next: the company type");
    expect(storedNote("trueNorth", { trueNorth: { ...tn, clusters, industries, companyType: "scale-up" } } as JhgBlock)).toContain("Next: hand over");
  });

  it("rides the operator note", () => {
    const stored = storedNote("trueNorth", { trueNorth: { postings } } as JhgBlock)!;
    expect(contextNote({ page: "true-north", stored })).toBe(`The member is looking at True North.\n\n${stored}`);
    expect(contextNote({ stored: null })).toBeNull();
  });
});
