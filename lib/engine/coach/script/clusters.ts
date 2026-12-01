// The cluster deck's arithmetic (docs/UX_COACH_CLUSTER_DECK.md §1, §4): which titles are dealt, how often the postings repeat
// each, the keepers its postings carry, the level a title string names, a cluster's coverage, the North Star role a primary
// would give — and the one rule the deck must satisfy before the write. Pure, shared by the step, the deck and the draft
// job's shaping. Nothing here is the model's to count.

import type { JhgPosting, JhgTitles } from "../../../careerops/types";
import { roleWithSeniority } from "../../../goal";
import type { FieldValue } from "./types";

export interface ClusterRow { name: string; titles: string[]; axes: string[]; buys: string; level: string; fit: string }

export const CLUSTER_CAPS = { clusters: 8, name: 80, buys: 200, recommended: 3 } as const;
export const CLUSTER_FITS = ["primary", "secondary", "adjacent"] as const;

/** The levels a title string can name, as the postings write them — longest match first so "Head of" beats "Manager". */
export const LEVELS = ["Head of", "Chief", "Director", "Principal", "Staff", "Lead", "Senior", "Intermediate", "Junior", "Manager"] as const;
const lower = (s: string) => s.trim().toLowerCase();

/** "Senior Delivery Lead" → "Senior"; "Head of Delivery" → "Head of"; "Delivery Lead" → "Lead"; "Scrum Master" → "" — the earliest level word in the title, longest when two start together. */
export function levelOf(title: string): string {
  const t = ` ${lower(title).replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ")} `;
  let best: { l: string; at: number } | null = null;
  for (const l of LEVELS) { const at = t.indexOf(` ${l.toLowerCase()} `); if (at >= 0 && (!best || at < best.at)) best = { l, at }; }
  return best?.l ?? "";
}

/** The levels a cluster's titles carry, most frequent first, then in the order the titles name them (most-posted first) — the segments of deck B. */
export function levelsOf(titles: readonly string[]): string[] {
  const n = new Map<string, { count: number; first: number }>();
  titles.forEach((t, i) => { const l = levelOf(t); if (!l) return; const e = n.get(l); if (e) e.count++; else n.set(l, { count: 1, first: i }); });
  return [...n.entries()].sort((a, b) => b[1].count - a[1].count || a[1].first - b[1].first).map(([l]) => l);
}

/** title (lower-cased) → how many postings carry it. */
export function titleCounts(postings: readonly JhgPosting[]): Map<string, number> {
  const n = new Map<string, number>();
  for (const p of postings) { const k = lower(p.title ?? ""); if (k) n.set(k, (n.get(k) ?? 0) + 1); }
  return n;
}
export const countOf = (title: string, postings: readonly JhgPosting[]): number => titleCounts(postings).get(lower(title)) ?? 0;

/** The titles the deck deals — target then analog, each most-posted first; excluded titles are never a card. */
export function dealtTitles(titles: JhgTitles | undefined, postings: readonly JhgPosting[]): string[] {
  const counts = titleCounts(postings);
  const by = (xs: readonly string[] | undefined) => [...new Set((xs ?? []).map((x) => x.trim()).filter(Boolean))].sort((a, b) => (counts.get(lower(b)) ?? 0) - (counts.get(lower(a)) ?? 0));
  const target = by(titles?.target);
  const seen = new Set(target.map(lower));
  return [...target, ...by(titles?.analog).filter((x) => !seen.has(lower(x)))];
}

/** The member's keepers a title's own postings repeat most — the grouping evidence on deck A's card. */
export function topKeepersFor(title: string, postings: readonly JhgPosting[], keepers: readonly string[], n = 3): string[] {
  const k = lower(title);
  const counts = new Map<string, number>();
  for (const p of postings) {
    if (lower(p.title ?? "") !== k) continue;
    for (const ph of p.phrases ?? []) { const key = lower(ph); if (key) counts.set(key, (counts.get(key) ?? 0) + 1); }
  }
  return keepers.filter((kp) => counts.has(lower(kp))).sort((a, b) => (counts.get(lower(b)) ?? 0) - (counts.get(lower(a)) ?? 0)).slice(0, n);
}

/** How many postings a set of titles covers. */
export function coverageOf(titles: readonly string[], postings: readonly JhgPosting[]): number {
  const set = new Set(titles.map(lower));
  return postings.filter((p) => set.has(lower(p.title ?? ""))).length;
}

/** Titles most-posted first — the order a cluster stores them (the first is the North Star's). */
export const byPosted = (titles: readonly string[], postings: readonly JhgPosting[]): string[] => [...titles].sort((a, b) => countOf(b, postings) - countOf(a, postings));

/** The role the North Star would read for this cluster — `deriveTrueNorth`'s formula. */
export const northStarRole = (c: Pick<ClusterRow, "titles" | "level">): string => roleWithSeniority({ role: c.titles[0] ?? "", seniority: c.level });

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean) : []);

/** The field's value as rows — anything else is no clusters. */
export function asRows(v: FieldValue | undefined): ClusterRow[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => (x && typeof x === "object" ? [{ name: str((x as Record<string, unknown>).name), titles: strs((x as Record<string, unknown>).titles), axes: strs((x as Record<string, unknown>).axes), buys: str((x as Record<string, unknown>).buys), level: str((x as Record<string, unknown>).level), fit: str((x as Record<string, unknown>).fit) }] : []));
}

export const rowComplete = (r: ClusterRow): boolean => !!r.name && r.titles.length > 0 && r.axes.length > 0 && !!r.buys && !!r.level;

/** Where the rows stand against the deck's rule — the first problem is the step's validation line. */
export function clustersProblem(rows: readonly ClusterRow[], dealt: readonly string[]): string | null {
  if (!rows.length) return "Place your titles first";
  const placed = new Set(rows.flatMap((r) => r.titles.map(lower)));
  const open = dealt.filter((t) => !placed.has(lower(t)));
  if (open.length) return open.length === 1 ? `${open[0]} is not placed yet` : `${open.length} titles are not placed yet`;
  if (rows.length > CLUSTER_CAPS.clusters) return `At most ${CLUSTER_CAPS.clusters} clusters`;
  const incomplete = rows.find((r) => !rowComplete(r));
  if (incomplete) return `${incomplete.name || "A cluster"} needs a name, its keepers, what the employer buys and a level`;
  const primaries = rows.filter((r) => r.fit === "primary").length;
  if (primaries !== 1) return primaries ? "Exactly one cluster is primary" : "Pick your primary";
  return null;
}

/** Drop a cluster that lost its last title; keep the rest as they are. */
export const pruneEmpty = (rows: readonly ClusterRow[]): ClusterRow[] => rows.filter((r) => r.titles.length > 0);

/** The draft job's answer (or any stored clusters) made safe for the deck: only dealt titles, each once; only the member's keepers; exactly one primary. */
export function shapeClusters(input: unknown, dealt: readonly string[], keepers: readonly string[], postings: readonly JhgPosting[]): ClusterRow[] {
  const dealtBy = new Map(dealt.map((t) => [lower(t), t]));
  const keeperBy = new Map(keepers.map((k) => [lower(k), k]));
  const taken = new Set<string>();
  const rows: ClusterRow[] = [];
  for (const r of asRows(input as FieldValue)) {
    const titles = byPosted(r.titles.flatMap((t) => { const k = lower(t); const d = dealtBy.get(k); if (!d || taken.has(k)) return []; taken.add(k); return [d]; }), postings);
    if (!titles.length) continue;
    const axes = [...new Set(r.axes.flatMap((a) => { const k = keeperBy.get(lower(a)); return k ? [k] : []; }))];
    const level = r.level && (LEVELS as readonly string[]).some((l) => l.toLowerCase() === r.level.toLowerCase()) ? LEVELS.find((l) => l.toLowerCase() === r.level.toLowerCase())! : r.level || levelsOf(titles)[0] || "";
    rows.push({ name: r.name.slice(0, CLUSTER_CAPS.name), titles, axes, buys: r.buys.slice(0, CLUSTER_CAPS.buys), level, fit: (CLUSTER_FITS as readonly string[]).includes(r.fit) ? r.fit : "" });
    if (rows.length >= CLUSTER_CAPS.clusters) break;
  }
  const primaries = rows.filter((r) => r.fit === "primary");
  if (primaries.length !== 1) {
    const keep = primaries[0] ?? [...rows].sort((a, b) => coverageOf(b.titles, postings) - coverageOf(a.titles, postings))[0];
    for (const r of rows) r.fit = r === keep ? "primary" : r.fit === "primary" ? "secondary" : r.fit;
  }
  return rows;
}
