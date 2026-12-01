import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { profileFromSetup } from "@/lib/careerops/profile-file";
import type { CareerOpsSetupV2 } from "@/lib/careerops/types";
import type { Profile } from "@/lib/types";
import { ClaudeRefusal, call, callJson, sourcesOf, usageLine } from "../claude";
import { resolvePrompt } from "../config";
import { getPromptOverride } from "../config-server";
import { applyCoachPatch } from "../coach/write";
import { INDUSTRIES_KNOWLEDGE, INDUSTRIES_PROMPT, INDUSTRIES_PROMPT_VERSION } from "../prompts/industries";
import { INDUSTRIES_MAX_SEARCHES, INDUSTRIES_MAX_URL_CHECKS, IndustriesSchema, industriesPayload, industriesPayloadEmpty, industriesSummary, industriesTask, toProfileIndustries, type IndustriesAnswer, type IndustriesResult } from "../research/industries";
import { urlWasFound } from "../research/postings";
import { mapLimit, opens } from "../sourcing/fetch";
import type { Handler } from "../run";

// True North Part C as a job (docs/SEARCH_TO_API_ASSESSMENT_2026-11-17.md §4 PR 4): one call with search and its own budget,
// the pages never in a transcript; then code opens every source and blanks a number behind a link that does not open; the
// rows land on jhg.trueNorth.industries through the coach's own path, unconfirmed — the coach asks the member which to keep.

export const INDUSTRIES_PROMPT_KEY = "job:industries";

function parseLoose(text: string): IndustriesAnswer | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { const r = IndustriesSchema.safeParse(JSON.parse(m[0])); return r.success ? r.data : null; } catch { return null; }
}

export const industries: Handler = async ({ uid, job, config, agent, log, progress, meter, cancelled }) => {
  const db = adminDb();
  const [profileSnap, setupSnap, override] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`users/${uid}/careerOps/setup`).get(), getPromptOverride(INDUSTRIES_PROMPT_KEY)]);
  const current = profileFromSetup({ profile: profileSnap.exists ? (profileSnap.data() as Profile) : null, setup: setupSnap.exists ? (setupSnap.data() as CareerOpsSetupV2) : null });
  const payload = industriesPayload(current, job.payload);
  if (industriesPayloadEmpty(payload)) throw new Error(!payload.region ? "No region to research — fix the location on True North." : "Nothing to research from — True North has no primary cluster and no target titles yet.");
  const cfg = config.agents[agent ?? "researcher"];
  const today = new Date().toISOString().slice(0, 10);
  await log(`researching: ${payload.problem || payload.titles.join(" · ")} · ${payload.region} · ${payload.stored.length} stored`);

  const prompt = resolvePrompt(INDUSTRIES_PROMPT, INDUSTRIES_PROMPT_VERSION, override);
  const system = `${prompt.text}\n\n# GROWTH SOURCE DIRECTORY\n\n${INDUSTRIES_KNOWLEDGE}`;
  const base = { model: cfg.model, effort: cfg.effort, maxTokens: cfg.maxTokens, system, messages: [{ role: "user" as const, content: industriesTask(payload, today) }], maxSearches: INDUSTRIES_MAX_SEARCHES };
  let answer: IndustriesAnswer;
  let sources: { url: string }[];
  await progress("Searching growth sources");
  try {
    const r = await callJson({ ...base, schema: IndustriesSchema });
    await meter(r.model, r.usage); await log(usageLine(r));
    answer = r.data; sources = sourcesOf(r.message.content);
  } catch (e) {
    if (e instanceof ClaudeRefusal) throw e;
    await log(`structured call failed (${e instanceof Error ? e.message : String(e)}) — retrying as text`);
    const r = await call({ ...base, system: `${system}\n\nAnswer with one JSON object only: { "industries": [{ "name", "why", "subSectors": [{ "name", "growthSignal", "source", "outlook" }] }], "note": "" }.` });
    await meter(r.model, r.usage); await log(usageLine(r));
    const parsed = parseLoose(r.text);
    if (!parsed) throw new Error("The model's answer was not a list of industries");
    answer = parsed; sources = r.sources;
  }
  await log(`${answer.industries.length} proposed, ${sources.length} sources`);
  if (await cancelled()) return null;

  // Verify by code: a number counts only behind a link search returned or one that opens now.
  const links = [...new Set(answer.industries.flatMap((i) => i.subSectors.map((s) => s.source.trim())).filter((u) => /^https?:\/\//i.test(u)))].slice(0, INDUSTRIES_MAX_URL_CHECKS);
  await progress(`Opening links · 0 of ${links.length}`);
  let checked = 0;
  const opened = new Set<string>();
  await mapLimit(links, 5, async (u) => {
    if (urlWasFound(u, sources) || (await opens(u))) opened.add(u); else await log(`dropped (source did not open): ${u}`);
    checked++;
    if (checked % 5 === 0 || checked === links.length) await progress(`Opening links · ${checked} of ${links.length}`);
  });
  if (await cancelled()) return null;

  const rows = toProfileIndustries(answer, opened, payload.stored);
  const sourced = rows.reduce((n, i) => n + (i.subSectors ?? []).filter((s) => s.source).length, 0);
  if (!rows.length) throw new Error("No industry came back with a sub-sector — try again, or ask the member for a source they trust.");
  await applyCoachPatch({ uid, coach: "trueNorth", patch: { jhg: { trueNorth: { industries: rows } } }, portal: payload.portal });
  const result: IndustriesResult = { count: rows.length, sourced, summary: industriesSummary(rows, answer.note?.trim() ?? "") };
  await progress(`${rows.length} industries on your True North page`);
  return result;
};
