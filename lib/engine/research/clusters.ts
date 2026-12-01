// The clusters draft — Part B's grouping as a job, not a turn (docs/UX_COACH_CLUSTER_DECK.md §2; docs/UX_JOURNEY_SCRIPTED_COACH.md
// §Part B "A-draft clusters"). Pure: the brief from the stored profile, the schema the model answers, the shaping that makes the
// answer safe for the deck (only dealt titles, only the member's keepers, exactly one primary). The handler
// (lib/engine/handlers/clusters.ts) does the one call. The result seeds the deck; the member confirms; the step writes. Tested.

import { z } from "zod";
import type { ProfileFile } from "../../careerops/profile-file";
import { CLUSTER_CAPS, countOf, dealtTitles, levelOf, shapeClusters, topKeepersFor, type ClusterRow } from "../coach/script/clusters";

export interface ClustersPayload {
  /** The dealt titles — target then analog, most-posted first — each with its posting count, its level and the keepers its postings repeat. */
  titles: { title: string; count: number; level: string; keepers: string[] }[];
  keepers: string[];
  region: string;
}

export function clustersPayload(profile: ProfileFile): ClustersPayload {
  const tn = profile.jhg?.trueNorth;
  const postings = tn?.postings ?? [];
  const keepers = (tn?.keepers ?? []).map((k) => k.trim()).filter(Boolean);
  const titles = dealtTitles(tn?.titles, postings).map((title) => ({ title, count: countOf(title, postings), level: levelOf(title), keepers: topKeepersFor(title, postings, keepers, 5) }));
  const region = profile.goal?.city?.trim() || profile.jhg?.identity?.location?.trim() || "";
  return { titles, keepers, region };
}

export const clustersPayloadEmpty = (p: ClustersPayload): boolean => !p.titles.length;

export const ClustersSchema = z.object({
  clusters: z.array(z.object({
    name: z.string().describe("The business problem the employer is hiring to solve — at most five words, never a job title"),
    titles: z.array(z.string()).describe("The dealt titles that belong, exactly as given, most-posted first"),
    axes: z.array(z.string()).describe("The member's keepers that belong to this problem, exactly as given"),
    buys: z.string().describe("One sentence: what the employer buys when they hire for this"),
    level: z.string().describe("The level the titles name — Senior, Lead, Head of… — or '' when none does"),
    fit: z.enum(["primary", "secondary", "adjacent"]).describe("Exactly one cluster is primary: the one the most postings ask for"),
  })).describe(`2–${CLUSTER_CAPS.recommended} clusters; every dealt title in exactly one`),
});
export type ClustersAnswer = z.infer<typeof ClustersSchema>;

export function clustersTask(p: ClustersPayload): string {
  return [
    `Region: ${p.region || "(not given)"}.`,
    `The member's keepers (the only phrases an axis may be): ${p.keepers.join(" · ") || "(none)"}.`,
    "The dealt titles, most-posted first — each with how many postings carry it, the level it names, and the keepers its postings repeat:",
    ...p.titles.map((t) => `- ${t.title} · ${t.count} posting${t.count === 1 ? "" : "s"}${t.level ? ` · level: ${t.level}` : ""}${t.keepers.length ? ` · keepers: ${t.keepers.join(", ")}` : ""}`),
    `Group every title into 2–${CLUSTER_CAPS.recommended} clusters by the business problem the employer is hiring to solve. Return the clusters as data.`,
  ].join("\n");
}

export interface ClustersResult { clusters: ClusterRow[]; unplaced: string[]; count: number; summary: string }

/** The answer made safe for the deck, and the line the job's status shows. */
export function clustersResult(answer: ClustersAnswer, profile: ProfileFile): ClustersResult {
  const tn = profile.jhg?.trueNorth;
  const postings = tn?.postings ?? [];
  const dealt = dealtTitles(tn?.titles, postings);
  const clusters = shapeClusters(answer.clusters, dealt, tn?.keepers ?? [], postings);
  const placed = new Set(clusters.flatMap((c) => c.titles.map((t) => t.toLowerCase())));
  const unplaced = dealt.filter((t) => !placed.has(t.toLowerCase()));
  const summary = clusters.length
    ? `Grouped ${dealt.length - unplaced.length} of ${dealt.length} titles into ${clusters.length} cluster${clusters.length === 1 ? "" : "s"}: ${clusters.map((c) => `${c.name}${c.fit === "primary" ? " (primary)" : ""}`).join(" · ")}${unplaced.length ? ` — ${unplaced.length} left for the member to place` : ""}.`
    : "No grouping came back — the member places the titles by hand.";
  return { clusters, unplaced, count: clusters.length, summary };
}
