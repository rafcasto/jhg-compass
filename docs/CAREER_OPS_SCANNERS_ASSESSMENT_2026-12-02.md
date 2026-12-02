# JobHacker Compass — career-ops' scanners, assessed for Target companies (and their NZ · AU equivalents)

**Status:** assessment (2026-12-02), with its first PR built the same day (`feat/sourcing-govt-nz`, §5 PR 1). Hangs off
`docs/AGENTIC_PIPELINE_PLAN.md` (§2 *fork career-ops, don't wrap it*; §4 step 2 sourcing; §5 the sources by country),
`docs/SEARCH_TO_API_ASSESSMENT_2026-11-17.md` (the verdict rule: API › job + search › keep) and `docs/RESEARCH_LIBRARY.md`
(research once, reuse many times; *Top employers* as a library section). Nothing here changes a decision they made.

**What prompted it.** Rafael, going through a member's Top 40, asked whether the list came from the boards' APIs or from the
model searching the web (it comes from the APIs: `lib/engine/handlers/companies.ts` pass 1, the proposal only to fill a gap or never,
`COMPANIES_PROPOSAL`). Then: could the upstream `career-ops` repo's scanners — the standard scanner, the reverse-ATS discovery sweep,
the community and niche scanners — find the target companies for us, and what are their equivalents for New Zealand and Australia?
Read at upstream `3a8f03f` (2026-12-01), MIT.

---

## 0. The rule for a verdict

The same three shapes as the search-to-API assessment, applied to a *source* rather than a search: **API** (code queries a structured
endpoint, zero tokens), **page** (code reads a server-rendered page a site publishes for people — allowed when its robots permit it
and the page is the site's own listing, never a scrape of a third party's aggregate), **skip** (the site refuses plain fetches or
forbids crawling; a 403 and a `Disallow: /` are both a no). Every row below was probed from this machine on 2026-12-02 — status,
robots, vendor, sitemap, schema.org `JobPosting`, inline JSON — so the verdicts are observed, not assumed.

---

## 1. The three scanners, what they are

| Scanner | Does | Reads | Needs a company list first? | Reuse here |
|---|---|---|---|---|
| `scan.mjs` (6.8k lines) | reads postings off the boards a user already tracks; title · location filters; loads the 190 provider plugins in `providers/` | `tracked_companies` · `job_boards` in `portals.yml` | **yes** — it scans a list, it does not make one | **no** for Target companies — the planner + `fromPostings` already play this role on an API; the providers are the engine's phase-2 *scan* step, not this |
| `scan-ats-full.mjs` (2.8k) | walks **every** public tenant of Greenhouse · Lever · Ashby · Workday · iCIMS · BambooHR · Paylocity · join.com · Workable, reads each board, keeps postings that match the filters | the public `Feashliaa/job-board-aggregator` dataset — **slugs only, no country** (8,333 Greenhouse · 4,368 Lever · 3,161 Ashby · 11,944 Workday) + Workable's 140 MB XML feed | **no** — the one that *discovers* employers | **yes, as a library fill** (§4) — never per member, never in a 120 s route |
| `scan-hn.mjs` · `scan-interamt.mjs` | a community thread (HN *Who is hiring*, US startups) · a public-sector aggregator (Interamt, every German public employer) | external feeds | no | **not these two** — the *pattern* is what transfers (§3) |

Two upstream files matter more for NZ · AU than the three named:

- **`scan-seek.mjs`** — Seek NZ and AU by keyword off the page's inlined `window.SEEK_REDUX_DATA` (employer, title, location, salary,
  posted date, Remote/Hybrid). Seek is where domestic employers post; Adzuna does not carry it and today it reaches us only through
  the metered Google-for-Jobs top-up. **Seek's robots (read 2026-12-02): `Disallow: */job/` and `Disallow: *?`** — the path form
  `/analyst-jobs/in-Auckland` (page 1) is allowed, `?page=N` is not. A port is page 1 only.
- **`discover-ats.mjs`** — company *name* → the vendor whose public JSON board answers with ≥ 1 job. Our `confirmCareersUrl` from a
  name rather than a URL.

---

## 2. Verdicts on reuse

| Question | Verdict | Why |
|---|---|---|
| Replace our companies job with `scan.mjs`? | **no** | it needs the list we are trying to make |
| Use the reverse-ATS sweep to find a member's Top 40? | **no per member; yes as a weekly library fill** | the dataset has no country: "NZ employers" means reading ~28k boards and bucketing by the postings' locations — 20–60 min and 28k requests; it belongs in `industryResearch/{region}_*` → *Top employers* (`docs/RESEARCH_LIBRARY.md §2`) read by `fromLibrary` before the model proposal, which then defaults to `COMPANIES_PROPOSAL=off` everywhere |
| Coverage of that sweep for NZ · AU | **partial — funded tech only** | Greenhouse · Lever · Ashby skew to startups (Xero, Sharesies, Halter, Rocket Lab…); the domestic majority — government, health, councils, banks, universities, Fonterra — runs SuccessFactors, PageUp, Springboard, Taleo, Workday or posts on Seek alone |
| Port `scan-hn` / `scan-interamt` | **no** | US startups · Germany. Build their NZ · AU equivalents instead (§3) |
| Port the 190 providers | **later, selectively** | the ATS registry (`lib/engine/sourcing/ats.ts`, six keyless JSON boards) needs the vendors NZ · AU actually use — PageUp, Springboard, SuccessFactors, Workday, JobAdder — so `confirmCareersUrl` stops answering `none` for most domestic employers |
| Licence | fine | MIT; the plan already says fork and embed (`AGENTIC_PIPELINE_PLAN.md §2`) |

---

## 3. The NZ · AU equivalents — probed

Public sector is the real gap: large, posts centrally, never on Greenhouse. Community sources (an HN thread) have no NZ · AU analogue at
scale; LinkedIn and Seek are where employers post directly — the category is skipped.

### 3a. New Zealand

| Source | Covers | Found (2026-12-02) | Verdict |
|---|---|---|---|
| **jobs.govt.nz** (Te Kawa Mataaho; Taleo, PeopleScout-hosted) | every public service agency — ministries, Crown entities, Health NZ, Corrections, Police, Customs, DOC… | **1,496 jobs**; `job_Sitemap.xml` lists every posting with `lastmod`; each posting page carries schema.org `JobPosting` with `hiringOrganization`; the Taleo search `jncustomsearch.searchResults` answers a server-rendered table — 20 rows, title · *at* organisation · location · listed · closing — by `in_skills` keyword and `in_location` region (a quoted name from its own select); robots block only jobseeker-account tools | **page — built, §5 PR 1.** The Interamt analogue |
| Kiwi Health Jobs | Health NZ regions and the wider health sector | Springboard ATS (NZ vendor); a 2 KB JS shell, no schema | needs a Springboard reader; second tier |
| Education Gazette (`gazette.education.govt.nz/vacancies`) | every school and kura vacancy | server-rendered, 20 a page, `?page=N`, no schema | page; only for members targeting education |
| Do Good Jobs | the for-purpose sector | board on `jobs.dogoodjobs.co.nz`, no schema | page; low priority |
| **Trade Me Jobs** | the second general board; domestic employers Seek doesn't carry | site `Disallow: /`; **the official API `Search/Jobs.json` answers unauthenticated, 25 rows a call (500 with OAuth)** | **API — once its terms for this use are answered** (open since 2026-11-17, `SEARCH_TO_API_ASSESSMENT §5 row 2`) |
| Student Job Search · New Kiwis · WorkHere | students · migrants | reachable (WorkHere 403); no feeds | not company sources |

### 3b. Australia

| Source | Covers | Found (2026-12-02) | Verdict |
|---|---|---|---|
| **APS Jobs** (`apsjobs.gov.au`) | the federal public service and the APS Gazette | Salesforce Experience Cloud (Aura); robots `Allow: /`; the sitemap lists pages, not jobs; search is an Aura JSON call | API-ish, but an Aura endpoint to reverse-engineer — second tier |
| **Careers Victoria** (`careers.vic.gov.au`) | the Victorian public sector | Drupal; the search page renders 15 `/job/…` links server-side; robots block Drupal internals only | **page — easy** |
| I Work for SA | the SA public sector | robots allow all; Aura hints | page |
| Jobs WA | the WA public sector | Drupal; the search renders no job links without JS | later |
| I work for NSW | the NSW public sector | **403 to a plain fetch and `Disallow: /`** | **skip** |
| Smart Jobs QLD | the QLD public sector | 200 with an empty body (JS shell) | later |
| Careers at Council | local government, nationwide | WordPress with `wp-json` and `/feed/` — but `Disallow: /` | skip unless the feed is offered; ask |
| **EthicalJobs** | the for-purpose sector's one real board | robots allow all; the search renders 30 job links server-side; no schema | **page — clean** |
| Jora | general aggregator (Seek-owned) | 403 + `Disallow: /` | skip; Adzuna + Careerjet already play this role |
| GradConnection · Prosple · Hatch | graduate and early career | GradConnection is Seek's; Prosple 403; Hatch links out to Workday/JobAdder | only for a graduate cohort |

### 3c. What the probes said about the regional ATS stack

Springboard (health NZ) · PageUp (universities, AU/NZ public sector — upstream has a verified provider) · Salesforce/Aura (APS Jobs,
Trade Me) · SuccessFactors and Workday (banks, corporates) · Taleo (jobs.govt.nz) · JobAdder (recruiters). None of the six in
`ats.ts` today.

---

## 4. How a regional source fits the pipeline

A regional board is **one adapter** in `lib/engine/sourcing/` behind the one `SourceAdapter` contract (`adapters.ts`), two fields wider
since this assessment: `countries` (the pipeline countries it covers — `configuredAdapters(env, country)` leaves it out for everyone else)
and `format: "html"` (the fetch hands the parse the page text instead of JSON; `getBody` in `fetch.ts`). Its rows go through
`fromPostings` like Adzuna's — so a member whose Top 40 should hold MBIE, ACC or a Victorian department now gets them from the boards'
pass, where before only the model's proposal could name them. `sourcingConfigured(env, country)` is now by country, so a free regional
source never makes the postings job say "via the APIs" for a country it does not cover.

The description of such a row is `""` when the board lists without describing (jobs.govt.nz): the phrases call says *(no description)*
and quotes nothing — never a phrase invented from a title.

---

## 5. The PRs, in order

| # | PR | Scope | Status |
|---|---|---|---|
| 1 | `feat/sourcing-govt-nz` | `lib/engine/sourcing/govt-nz.ts` (URL · parse · the site's location names · a city → region map · entities · dates · the multi-site place rule) · `SourceAdapter.countries` / `format` · `configuredAdapters` / `sourcingConfigured` by country · `getBody` · both handlers' skip lines · `GOVTNZ=off` · tests | **built 2026-12-02**; live-checked on three searches (DOC, Oranga Tamariki, DIA, NZ Police, Customs, Health NZ) |
| 2 | Trade Me `Search/Jobs.json` | an API adapter, NZ; unauthenticated first | blocked on terms — one email |
| 3 | Careers Victoria + EthicalJobs | two `format: "html"` adapters, AU | ready to build |
| 4 | The ATS registry, regional | PageUp · Springboard · SuccessFactors · Workday · JobAdder detection in `ats.ts` (port from upstream `_registry.mjs`), so `confirmCareersUrl` confirms domestic careers pages | ready to build |
| 5 | The reverse-ATS library fill | a scheduled engine job over the aggregator dataset writing regional *Top employers*; `fromLibrary` in the companies handler between the boards' pass and the proposal; `COMPANIES_PROPOSAL=off` the default | after `docs/RESEARCH_LIBRARY.md` is approved |
| 6 | APS Jobs (Aura) · Seek page 1 | measured after 1–4 | later |

## 6. Decisions open

1. **Trade Me API terms** for this use — ask; ship NZ on jobs.govt.nz + the existing sources until answered.
2. **Careers at Council's RSS** — on a site that says `Disallow: /`; ask before reading it.
3. **Seek page 1** — allowed by robots; worth it only if the Google-for-Jobs top-up's metered count says so after PR 1 lands.
