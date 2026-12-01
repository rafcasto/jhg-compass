import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { profileFromSetup } from "@/lib/careerops/profile-file";
import type { CareerOpsSetupV2 } from "@/lib/careerops/types";
import type { Profile } from "@/lib/types";
import { ClaudeRefusal, callJson, usageLine } from "../claude";
import { resolvePrompt } from "../config";
import { getPromptOverride } from "../config-server";
import { CLUSTERS_PROMPT, CLUSTERS_PROMPT_VERSION } from "../prompts/clusters";
import { ClustersSchema, clustersPayload, clustersPayloadEmpty, clustersResult, clustersTask } from "../research/clusters";
import type { Handler } from "../run";

// The clusters draft as a job (docs/UX_COACH_CLUSTER_DECK.md §2): one structured call over the stored titles, keepers and
// postings — no search — shaped by code so only dealt titles, only the member's keepers and exactly one primary come back.
// It writes nothing to the profile: the result seeds the deck, the member confirms card by card, the step writes.

export const CLUSTERS_PROMPT_KEY = "job:clusters";

export const clusters: Handler = async ({ uid, config, agent, log, progress, meter }) => {
  const db = adminDb();
  const [profileSnap, setupSnap, override] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`users/${uid}/careerOps/setup`).get(), getPromptOverride(CLUSTERS_PROMPT_KEY)]);
  const profile = profileFromSetup({ profile: profileSnap.exists ? (profileSnap.data() as Profile) : null, setup: setupSnap.exists ? (setupSnap.data() as CareerOpsSetupV2) : null });
  const payload = clustersPayload(profile);
  if (clustersPayloadEmpty(payload)) throw new Error("No target or analog titles are stored yet — sort the titles first.");
  await log(`${payload.titles.length} titles · ${payload.keepers.length} keepers`);
  await progress("Grouping your titles");
  const cfg = config.agents[agent ?? "researcher"];
  const prompt = resolvePrompt(CLUSTERS_PROMPT, CLUSTERS_PROMPT_VERSION, override);
  try {
    const r = await callJson({ model: cfg.model, effort: "low", maxTokens: Math.min(cfg.maxTokens, 4000), system: prompt.text, messages: [{ role: "user", content: clustersTask(payload) }], schema: ClustersSchema });
    await meter(r.model, r.usage); await log(usageLine(r));
    const result = clustersResult(r.data, profile);
    await log(result.summary);
    return result;
  } catch (e) {
    if (e instanceof ClaudeRefusal) throw e;
    throw new Error(`The grouping did not come back (${e instanceof Error ? e.message : String(e)}) — place the titles by hand, or try again.`);
  }
};
