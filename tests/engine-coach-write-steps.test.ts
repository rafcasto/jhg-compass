import { describe, it, expect, vi, beforeEach } from "vitest";

// The scripted steps through applyCoachPatch, against an in-memory Firestore (docs/UX_SCRIPTED_COACH.md §2; decision C).
// Two defects fixed 2026-12-01: a step's partial `boundaries` replaced the steps before it (mergeOwnBlocks laid the block
// over the stored one only one key deep), and Part A's derived `goal.salary` never reached a goal home (a file's goal
// became the intake goal only when it named a role). The True North page read neither.

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/grants", () => ({ grantJobSearchOnCompletion: async () => false }));

const store = new Map<string, Record<string, unknown>>();
const deepMerge = (a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const cur = out[k];
    out[k] = v && typeof v === "object" && !Array.isArray(v) && cur && typeof cur === "object" && !Array.isArray(cur) ? deepMerge(cur as Record<string, unknown>, v as Record<string, unknown>) : v;
  }
  return out;
};
vi.mock("@/lib/firebase/admin", () => ({
  adminDb: () => ({
    doc: (path: string) => ({
      get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
      set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => { store.set(path, opts?.merge && store.has(path) ? deepMerge(store.get(path)!, data) : data); },
    }),
  }),
}));

import { applyCoachPatch } from "@/lib/engine/coach/write";
import { findStep, type StepValues } from "@/lib/engine/coach/script";
import { TRUE_NORTH_SCRIPT as S } from "@/lib/engine/coach/script/true-north";
import { profileFromSetup } from "@/lib/careerops/profile-file";
import { jhSectionFields } from "@/lib/jobhacking/sections";
import type { CareerOpsSetupV2 } from "@/lib/careerops/types";
import type { Profile } from "@/lib/types";

const uid = "u1";
const setup = () => store.get(`users/${uid}/careerOps/setup`) as CareerOpsSetupV2 | undefined;
const account = () => store.get(`users/${uid}`) as Profile | undefined;
const current = () => profileFromSetup({ profile: account() ?? null, setup: setup() ?? null });
const answer = (id: string, values: StepValues) => {
  const step = findStep(S, id)!;
  return applyCoachPatch({ uid, coach: "trueNorth", patch: step.patch(values, current()), portal: "jobhacking" });
};

describe("applyCoachPatch · the scripted steps", () => {
  beforeEach(() => { store.clear(); store.set(`users/${uid}`, { email: "m@x.y", firstName: "Mia", lastName: "Ng", goal: { role: "Delivery Lead", city: "Auckland" } }); });

  it("each step lands beside the steps before it — a partial boundaries never wipes the stored keys", async () => {
    await answer("pay", { currency: "NZD", salaryLower: "140,000", salaryUpper: "170,000", salaryFloor: "130,000" });
    await answer("rights", { authorizedIn: ["New Zealand"], needsSponsorship: "N", visaStatus: "NZ permanent resident" });
    await answer("place", { willWorkIn: "Auckland", exclude: "", remote: "Yes, NZ time zones", localHybrid: "Up to 3 days" });
    const b = setup()?.jhg?.trueNorth?.boundaries;
    expect(b).toMatchObject({ currency: "NZD", salaryFloor: "130,000", authorizedIn: ["New Zealand"], visaStatus: "NZ permanent resident", willWorkIn: "Auckland", remote: "Yes, NZ time zones" });
    // The slot moves on: every answered step reads back as done.
    for (const id of ["pay", "rights", "place"]) expect(findStep(S, id)!.done(current(), { jobs: [] })).toBe(true);
  });

  it("the True North sections read the derived keys as the steps land", async () => {
    await answer("pay", { currency: "NZD", salaryLower: "140,000", salaryUpper: "170,000", salaryFloor: "130,000" });
    const signals1 = { setup: setup(), profile: account() };
    expect(jhSectionFields("salary", signals1)).toMatchObject({ salary: "NZD 140,000–170,000", floor: "NZD 130,000", compTargets: "Target NZD 140,000–170,000; floor NZD 130,000." });
    // The Compass goal is the home in effect: salary joins the role there, the source never flips to intake.
    expect(account()?.goal).toMatchObject({ role: "Delivery Lead", city: "Auckland", salary: "NZD 140,000–170,000" });
    expect(setup()?.goalSource).toBeUndefined();
    expect(setup()?.intakeGoal).toBeUndefined();

    await answer("rights", { authorizedIn: ["New Zealand"], needsSponsorship: "N", visaStatus: "NZ permanent resident" });
    await answer("place", { willWorkIn: "Auckland", exclude: "", remote: "Yes, NZ time zones", localHybrid: "Up to 3 days" });
    const signals = { setup: setup(), profile: account() };
    // `needsSponsorship` is carried only when true (profile-yaml.ts: a `false` would read as a checked fact).
    expect(jhSectionFields("work-rights", signals)).toEqual({ visaStatus: "NZ permanent resident", authorizedIn: ["New Zealand"], needsSponsorship: undefined });
    expect(jhSectionFields("location", signals)).toMatchObject({ flexibility: "Remote: Yes, NZ time zones; Local hybrid: Up to 3 days" });
    // The pay rule still holds after later steps — its inputs were not wiped.
    expect(jhSectionFields("salary", signals)).toMatchObject({ floor: "NZD 130,000" });
  });

  it("writes the derived goal to the intake home while that is in effect", async () => {
    store.set(`users/${uid}/careerOps/setup`, { goalSource: "intake", intakeGoal: { role: "Head of Delivery" } });
    await answer("pay", { currency: "AUD", salaryLower: "180,000", salaryUpper: "210,000", salaryFloor: "170,000" });
    expect(setup()?.intakeGoal).toMatchObject({ role: "Head of Delivery", salary: "AUD 180,000–210,000" });
    expect(account()?.goal).toEqual({ role: "Delivery Lead", city: "Auckland" }); // the Compass goal untouched
  });
});
