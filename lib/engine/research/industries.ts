// The industries job — True North Part C as a job, not a turn (docs/SEARCH_TO_API_ASSESSMENT_2026-11-17.md §2 rows 3–4, §4 PR 4;
// CLAUDE.md "Research is a job, not a turn"). Inside a turn the coach has five searches and spends them finding a ranking page;
// here the model proposes up to ten industries with sub-sectors, each with a growth number and the URL search returned, in one
// call with its own budget — and code opens every source, blanks the number behind a link that does not open, and writes
// jhg.trueNorth.industries through the coach's own path. The coach then asks the member which two or three to keep. Pure. Tested.

import { z } from "zod";
import type { ProfileFile } from "../../careerops/profile-file";
import type { JhgIndustry, JhgSubSector } from "../../careerops/types";
import type { ProfilePortal } from "../../jobhacking/sections";

export const INDUSTRIES_TARGET = { propose: 10, keep: 3 } as const;
export const INDUSTRIES_MAX_SEARCHES = 12;
export const INDUSTRIES_MAX_URL_CHECKS = 40;

export interface IndustriesPayload {
  region: string;
  /** The primary cluster — the problem the industries must buy. */
  problem: string;
  buys: string;
  titles: string[];
  keepers: string[];
  /** Sources the member named in the conversation, used first. */
  sources: string[];
  /** Already on the page — a confirmed sub-sector is never overwritten. */
  stored: JhgIndustry[];
  portal: ProfilePortal;
}

const strings = (v: unknown, max = 8): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim()).slice(0, max) : []);

export function industriesPayload(profile: ProfileFile, hints: Record<string, unknown> = {}): IndustriesPayload {
  const tn = profile.jhg?.trueNorth;
  const primary = (tn?.clusters ?? []).find((c) => c.fit === "primary") ?? tn?.clusters?.[0];
  const region = (typeof hints.region === "string" && hints.region.trim()) || profile.goal?.city?.trim() || profile.jhg?.identity?.location?.trim() || profile.contact?.location?.trim() || [profile.jhg?.identity?.city, profile.jhg?.identity?.country].filter(Boolean).join(", ");
  return {
    region,
    problem: primary?.name?.trim() ?? "",
    buys: primary?.buys?.trim() ?? "",
    titles: strings(primary?.titles ?? tn?.titles?.target, 6),
    keepers: strings(tn?.keepers, 5),
    sources: strings(hints.sources, 4),
    stored: tn?.industries ?? [],
    portal: hints.portal === "compass" ? "compass" : "jobhacking",
  };
}

/** Nothing to research from — no region and no problem or titles. */
export const industriesPayloadEmpty = (p: IndustriesPayload): boolean => !p.region || (!p.problem && !p.titles.length);

export const IndustriesSchema = z.object({
  industries: z.array(z.object({
    name: z.string().describe("The industry, as the region's statistics or press name it"),
    why: z.string().describe("One line: how this industry buys the member's problem"),
    subSectors: z.array(z.object({
      name: z.string().describe("The sub-sector"),
      growthSignal: z.string().describe("A growth number for this sub-sector with its date — '' when you found none"),
      source: z.string().describe("The URL search returned for the number, exactly as returned — never constructed; '' when none"),
      outlook: z.enum(["sunrise", "sunset", ""]).describe("sunrise when the number is growing, sunset when flat or shrinking, '' when there is no number"),
    })).describe("1–3 sub-sectors, each with its own number where you found one"),
  })).describe(`Up to ${INDUSTRIES_TARGET.propose} industries in the region that buy the problem, the strongest growers first`),
  note: z.string().describe("One line on coverage — which sources answered, what was thin; '' when nothing to say"),
});
export type IndustriesAnswer = z.infer<typeof IndustriesSchema>;

export function industriesTask(p: IndustriesPayload, today: string): string {
  return [
    `Today: ${today}.`,
    `Region: ${p.region}.`,
    `The problem the member is hired to solve: ${p.problem || "(no cluster yet — use the titles)"}${p.buys ? ` — what the employer buys: ${p.buys}` : ""}.`,
    p.titles.length ? `The titles the market posts for it: ${p.titles.join(" · ")}.` : "",
    p.keepers.length ? `The phrases their postings repeat: ${p.keepers.join(" · ")}.` : "",
    p.sources.length ? `Sources the member trusts — use these first: ${p.sources.join(" · ")}.` : "",
    p.stored.length ? `Already on their page (keep, do not repeat): ${p.stored.map((i) => i.name).join(" · ")}.` : "",
    `Return up to ${INDUSTRIES_TARGET.propose} industries, the strongest growers first, each with 1–3 sub-sectors and a growth number per sub-sector where one exists.`,
  ].filter(Boolean).join("\n");
}

const lower = (s: string | undefined) => (s ?? "").trim().toLowerCase();
const absolute = (u: string) => /^https?:\/\//i.test(u.trim());

/**
 * The answer as the page stores it: a number counts only behind a link code opened (`opened`), else the sub-sector keeps its
 * name and nothing else; an industry with no sub-sector left is dropped; a stored industry whose sub-sector the member confirmed
 * keeps every confirmed row as it is. Confirmed stays "" on every new row — the member confirms in the conversation.
 */
export function toProfileIndustries(answer: IndustriesAnswer, opened: ReadonlySet<string>, stored: readonly JhgIndustry[], max = INDUSTRIES_TARGET.propose): JhgIndustry[] {
  const out: JhgIndustry[] = stored.filter((i) => (i.subSectors ?? []).some((s) => s.confirmed === "Y")).map((i) => ({ ...i, subSectors: (i.subSectors ?? []).filter((s) => s.confirmed === "Y") }));
  const seen = new Set(out.map((i) => lower(i.name)));
  for (const i of answer.industries) {
    const name = i.name.trim();
    if (!name || seen.has(lower(name))) continue;
    const subSectors: JhgSubSector[] = i.subSectors.map((s) => {
      const ok = absolute(s.source) && opened.has(s.source.trim()) && !!s.growthSignal.trim();
      return ok ? { name: s.name.trim(), growthSignal: s.growthSignal.trim(), source: s.source.trim(), outlook: s.outlook, confirmed: "" } : { name: s.name.trim(), growthSignal: "", source: "", outlook: "", confirmed: "" };
    }).filter((s) => s.name);
    if (!subSectors.length) continue;
    out.push({ name, subSectors });
    seen.add(lower(name));
    if (out.length >= max) break;
  }
  return out;
}

/** The table the coach reads next turn — one line an industry, its sub-sectors with their numbers; a row without a number says so. */
export function industriesSummary(rows: readonly JhgIndustry[], note: string): string {
  if (!rows.length) return `No industry came back with a growth number behind a link that opens.${note ? ` ${note}` : ""}`;
  const lines = rows.map((i, n) => `${n + 1}. ${i.name}${(i.subSectors ?? []).some((s) => s.confirmed === "Y") ? " (confirmed)" : ""}\n${(i.subSectors ?? []).map((s) => `   - ${s.name}: ${s.growthSignal ? `${s.growthSignal} · ${s.outlook || "no outlook"} · ${s.source}` : "no number found — ask the member for a source, or leave the outlook blank"}`).join("\n")}`);
  const sourced = rows.reduce((n, i) => n + (i.subSectors ?? []).filter((s) => s.source).length, 0);
  return [`${rows.length} industries on the page, ${sourced} sub-sectors with an opened source. Ask the member which two or three to keep, first one first; then write industries with those rows and confirmed "Y".`, ...lines, note ? `Coverage: ${note}` : ""].filter(Boolean).join("\n");
}

export interface IndustriesResult { count: number; sourced: number; summary: string }
