// NZ Government Jobs (jobs.govt.nz) — Te Kawa Mataaho's one board for the public service: ministries, agencies, Crown entities,
// Health NZ, Corrections, Police… (docs/CAREER_OPS_SCANNERS_ASSESSMENT_2026-12-02.md §3 — the Interamt analogue for NZ). Those
// employers post on no Greenhouse or Lever board and only some of them on Seek, so without this source a member's Top 40 in NZ
// has no public sector in it. Taleo-hosted (PeopleScout): the search answers a server-rendered HTML table — 20 rows a page,
// title · "at <organisation>" · location · date listed · closing date — and that table is what this adapter reads; there is no
// JSON. Free, keyless, nz only; GOVTNZ=off switches it off. Pure: the URL and the parse. The fetch is in ./fetch.ts. Tested.
// Read 2026-12-02: 1,496 jobs; `in_skills` is the keyword, `in_location` one of the site's own quoted region names.

import type { PipelineCountry, SourcedPosting } from "./keys";

export const GOVTNZ_BASE = "https://jobs.govt.nz/jobtools/jncustomsearch.searchResults";
export const GOVTNZ_ORGANID = "16563";
export const GOVTNZ_COUNTRIES: readonly PipelineCountry[] = ["nz"];
export const GOVTNZ_PAGE_SIZE = 20;

/** On unless the host says GOVTNZ=off — there is no key to set. */
export const govtNzConfigured = (env: Record<string, string | undefined> = process.env): boolean => (env.GOVTNZ ?? "").trim().toLowerCase() !== "off";

/** The site's own location values (its `in_location` select, read 2026-12-02): regions, four cities, and the places it posts abroad. */
export const GOVTNZ_LOCATIONS = ["Auckland", "Bay of Plenty", "Canterbury", "Central Plateau", "Christchurch", "Coromandel", "Dunedin", "Gisborne", "Greymouth", "Hauraki", "Hawkes Bay", "Manawatu-Whanganui", "Marlborough", "Nelson - Marlborough", "Northland", "Otago", "Southland", "Taranaki", "Tasman", "Waikato", "Wellington", "West Coast", "Flexible Location", "Multiple Locations"] as const;

// A city the member writes that the site files under a region.
const CITY_TO_LOCATION: Record<string, string> = {
  hamilton: "Waikato", tauranga: "Bay of Plenty", rotorua: "Bay of Plenty", whakatane: "Bay of Plenty", "palmerston north": "Manawatu-Whanganui", whanganui: "Manawatu-Whanganui",
  napier: "Hawkes Bay", hastings: "Hawkes Bay", queenstown: "Otago", nelson: "Nelson - Marlborough", blenheim: "Marlborough", whangarei: "Northland", "new plymouth": "Taranaki",
  invercargill: "Southland", "lower hutt": "Wellington", "upper hutt": "Wellington", porirua: "Wellington", "hutt valley": "Wellington", taupo: "Central Plateau", timaru: "Canterbury",
};

/** The site's location value for a member's city — "" (country-wide) when the site has no name for it, so a query never asks for a place the board cannot answer. */
export function govtNzLocation(where: string): string {
  const w = where.trim().toLowerCase().replace(/\s+/g, " ");
  if (!w) return "";
  return GOVTNZ_LOCATIONS.find((l) => l.toLowerCase() === w) ?? CITY_TO_LOCATION[w] ?? "";
}

export interface GovtNzQuery { what: string; where: string }

export function govtNzUrl(q: GovtNzQuery): string {
  const u = new URL(GOVTNZ_BASE);
  u.searchParams.set("in_organid", GOVTNZ_ORGANID);
  u.searchParams.set("in_jobDate", "All");
  u.searchParams.set("in_orderby", "dateinput desc");
  u.searchParams.set("in_skills", q.what);
  const loc = govtNzLocation(q.where);
  if (loc) u.searchParams.set("in_location", `"${loc}"`);
  return u.toString();
}

/** The posting's page — the link the results table carries, made absolute; it opens with a schema.org JobPosting on it. */
export const govtNzJobUrl = (jnCounter: string): string => `https://jobs.govt.nz/jobtools/jncustomsearch.viewFullSingle?in_organid=${GOVTNZ_ORGANID}&in_jnCounter=${jnCounter}`;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", amacr: "ā", emacr: "ē", imacr: "ī", omacr: "ō", umacr: "ū" };

/** HTML entities the page uses — numeric, hex, the named few, and the macron names te reo needs; whitespace collapsed. */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  }).replace(/\s+/g, " ").trim();
}

const MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };

/** The table's "02-Sep-2026" → "2026-09-02"; "" when it isn't that. */
export function govtNzDate(s: string): string {
  const m = s.trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  const mm = m && MONTHS[m[2].toLowerCase()];
  return m && mm ? `${m[3]}-${mm}-${m[1].padStart(2, "0")}` : "";
}

const ROW_RE = /<tr>([\s\S]*?)<\/tr>/gi;
const LINK_RE = /<a\s+href="jncustomsearch\.viewFullSingle\?[^"]*?in_jnCounter=(\d+)[^"]*"[^>]*>([\s\S]*?)<\/a>/i;
const AT_RE = /<div>\s*at\s+([^<]*)<\/div>/i;
const cell = (row: string, cls: string): string => { const m = row.match(new RegExp(`class="${cls}">([^<]*)<`, "i")); return m ? decodeEntities(m[1]) : ""; };

/** The location cell as one place: a multi-site role lists "Auckland - Manukau;Auckland - Otara;…" and reads as its region; unrelated places keep their first three. */
export function govtNzPlace(cellText: string): string {
  const parts = [...new Set(cellText.split(";").map((x) => x.trim()).filter(Boolean))];
  if (parts.length <= 1) return parts[0] ?? "";
  const regions = [...new Set(parts.map((x) => x.split(" - ")[0].trim()))];
  return regions.length === 1 ? regions[0] : regions.slice(0, 3).join(", ");
}

/** The results table → postings. A row without an id, a title or an organisation is skipped. The description is "" — the table lists, it does not describe. */
export function parseGovtNz(html: unknown): SourcedPosting[] {
  if (typeof html !== "string") return [];
  const out: SourcedPosting[] = [];
  for (const m of html.matchAll(ROW_RE)) {
    const row = m[1];
    if (!/class="job_title"/i.test(row)) continue;
    const link = row.match(LINK_RE);
    const at = row.match(AT_RE);
    if (!link || !at) continue;
    const externalId = link[1], title = decodeEntities(link[2].replace(/<[^>]*>/g, "")), company = decodeEntities(at[1]);
    if (!externalId || !title || !company) continue;
    out.push({ source: "govtnz", externalId, title, company, location: govtNzPlace(cell(row, "job_location")), country: "nz", url: govtNzJobUrl(externalId), description: "", postedAt: govtNzDate(cell(row, "job_listed")) });
  }
  return out;
}
