import { describe, it, expect } from "vitest";
import { ADAPTERS, configuredAdapters } from "@/lib/engine/sourcing/adapters";
import { SOURCES, SOURCE_LABELS } from "@/lib/engine/sourcing/keys";
import { GOVTNZ_LOCATIONS, decodeEntities, govtNzConfigured, govtNzDate, govtNzJobUrl, govtNzLocation, govtNzPlace, govtNzUrl, parseGovtNz } from "@/lib/engine/sourcing/govt-nz";

// NZ Government Jobs (docs/CAREER_OPS_SCANNERS_ASSESSMENT_2026-12-02.md §3): the public service's one board, read as the HTML table it
// is — free, keyless, NZ only, first in line for an NZ member and absent for everyone else.

// Two rows as the site served them on 2026-12-02 (salary placeholders and all), one row without a link, and the header row.
const PAGE = `<table><thead><tr><th>Position</th><th>Location</th><th>Date listed</th><th>Closing date</th></tr></thead><tbody>
<tr>
\t\t<td class="job_title"><div class="position"><A HREF="jncustomsearch.viewFullSingle?in_organid=16563&amp;in_jnCounter=224845067&amp;in_orderby=date" onMouseOver="window.status='View details'; return true;" onMouseOut="window.status='';return true;">Psychiatrist | Greymouth</a></div><div>at Health New Zealand - Te Whatu Ora Te Tai o Poutini West Coast</div><div class="salary-range"><span class="minimum-sal"><MIN_SAL_PA></span><span class="salary-divider"> - </span><span class="maximum-sal"><MAX_SAL_PA></span></div><div class="highlight Permanent Part time"></div></td>
\t\t<td class="job_location">Greymouth</td>
\t\t<td class="job_listed">02-Sep-2026</td>
\t\t<td class="job_closing">07-Dec-2026</td>
</tr>
<tr>
\t\t<td class="job_title"><div class="position"><A HREF="jncustomsearch.viewFullSingle?in_organid=16563&amp;in_jnCounter=226733446&amp;in_skills=product+manager&amp;in_orderby=date">Senior Policy Advisor, te ao M&#257;ori &amp; Pacific</a></div><div>at Te Puni K&#333;kiri  - Ministry of M&amacr;ori Development</div></td>
\t\t<td class="job_location">Wellington</td>
\t\t<td class="job_listed">27-Nov-2026</td>
\t\t<td class="job_closing">11-Dec-2026</td>
</tr>
<tr><td class="job_title"><div class="position">No link here</div><div>at Nobody</div></td><td class="job_location">Auckland</td></tr>
</tbody></table>`;

describe("NZ Government Jobs", () => {
  it("is a free source for NZ alone, first in the run order, off only by GOVTNZ=off", () => {
    expect(SOURCES[0]).toBe("govtnz");
    expect(SOURCE_LABELS.govtnz).toBe("NZ Government Jobs");
    expect(ADAPTERS.govtnz).toMatchObject({ metered: false, format: "html", countries: ["nz"] });
    expect(govtNzConfigured({})).toBe(true);
    expect(govtNzConfigured({ GOVTNZ: "off" })).toBe(false);
    expect(configuredAdapters({}, "nz").map((a) => a.source)).toEqual(["govtnz"]);
    expect(configuredAdapters({ CAREERJET_AFFID: "a" }, "nz").map((a) => a.source)).toEqual(["govtnz", "careerjet"]);
    expect(configuredAdapters({ CAREERJET_AFFID: "a" }, "au").map((a) => a.source)).toEqual(["careerjet"]);
    expect(configuredAdapters({ GOVTNZ: "off" }, "nz")).toEqual([]);
    // No country asked: every configured adapter, as sourcingConfigured() with no country reads it.
    expect(configuredAdapters({}).map((a) => a.source)).toEqual(["govtnz"]);
  });
  it("asks the Taleo search by keyword, newest first, and by the site's own location name when it has one for the city", () => {
    const u = new URL(govtNzUrl({ what: "product manager", where: "Wellington" }));
    expect(u.origin + u.pathname).toBe("https://jobs.govt.nz/jobtools/jncustomsearch.searchResults");
    expect(u.searchParams.get("in_organid")).toBe("16563");
    expect(u.searchParams.get("in_skills")).toBe("product manager");
    expect(u.searchParams.get("in_orderby")).toBe("dateinput desc");
    expect(u.searchParams.get("in_location")).toBe('"Wellington"');
    expect(new URL(govtNzUrl({ what: "analyst", where: "Hamilton" })).searchParams.get("in_location")).toBe('"Waikato"');
    expect(new URL(govtNzUrl({ what: "analyst", where: "" })).searchParams.has("in_location")).toBe(false);
    // A city the board has no name for is asked country-wide, never as a place it would answer with nothing.
    expect(new URL(govtNzUrl({ what: "analyst", where: "Kaikohe" })).searchParams.has("in_location")).toBe(false);
    expect(govtNzLocation("auckland")).toBe("Auckland");
    expect(govtNzLocation("Palmerston  North")).toBe("Manawatu-Whanganui");
    expect(GOVTNZ_LOCATIONS).toContain("Christchurch");
  });
  it("parses the results table into postings — organisation, location, listed date — and skips a row without a link", () => {
    const rows = parseGovtNz(PAGE);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ source: "govtnz", externalId: "224845067", title: "Psychiatrist | Greymouth", company: "Health New Zealand - Te Whatu Ora Te Tai o Poutini West Coast", location: "Greymouth", country: "nz", url: govtNzJobUrl("224845067"), description: "", postedAt: "2026-09-02" });
    expect(rows[1]).toMatchObject({ externalId: "226733446", title: "Senior Policy Advisor, te ao Māori & Pacific", company: "Te Puni Kōkiri - Ministry of Māori Development", location: "Wellington", postedAt: "2026-11-27" });
    expect(rows[1].url).toBe("https://jobs.govt.nz/jobtools/jncustomsearch.viewFullSingle?in_organid=16563&in_jnCounter=226733446");
    expect(parseGovtNz({ results: [] })).toEqual([]);
    expect(parseGovtNz("<html><body>1496 jobs available</body></html>")).toEqual([]);
  });
  it("reads the table's dates and entities", () => {
    expect(govtNzDate("02-Sep-2026")).toBe("2026-09-02");
    expect(govtNzDate("7-Dec-2026")).toBe("2026-12-07");
    expect(govtNzDate("2026-09-02")).toBe("");
    expect(govtNzDate("02-Foo-2026")).toBe("");
    expect(decodeEntities("M&#333;  te &amp; t&umacr;nga&#160;x &#x16B;")).toBe("Mō te & tūnga x ū");
    // A multi-site role (NZ Police, 2026-12-02) lists every station; it reads as its region.
    expect(govtNzPlace("Auckland - Auckland;Auckland - Manukau;Auckland - Otara;Auckland")).toBe("Auckland");
    expect(govtNzPlace("Wellington;Christchurch;Dunedin;Hamilton")).toBe("Wellington, Christchurch, Dunedin");
    expect(govtNzPlace("Greymouth")).toBe("Greymouth");
    expect(govtNzPlace("")).toBe("");
  });
});
