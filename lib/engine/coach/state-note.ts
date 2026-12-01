// What is stored right now, said by the operator every turn (CLAUDE.md "code checks, the model converses"). The first message
// carries the profile as YAML once; later turns are the member's words alone — so a conversation that started before the
// scripted steps landed their keys never hears of them, and a small model fills the gap by asking the member to re-upload a
// file (the dead end seen 2026-12-01). The note lists the coach's inputs as code reads them — counts, names, the next thing to
// do — cache-safe, per turn, from the stored profile. Nothing here is the model's to count or rank. Pure. Tested.

import type { CoachKey } from "./keys";
import type { JhgBlock } from "../../careerops/types";
import { POSTINGS_TARGET } from "../research/postings";

const list = (xs: readonly string[] | undefined): string => (xs?.length ? xs.join(" · ") : "none yet");

/** The operator's line on what the page holds now and what comes next — null for a coach without one. */
export function storedNote(coach: CoachKey, jhg: JhgBlock | undefined | null): string | null {
  if (coach !== "trueNorth") return null;
  const tn = jhg?.trueNorth;
  const postings = tn?.postings?.length ?? 0;
  const keepers = tn?.keepers ?? [];
  const t = tn?.titles ?? {};
  const clusters = tn?.clusters ?? [];
  const industries = tn?.industries ?? [];
  const companyType = tn?.companyType?.trim() ?? "";
  const next = postings < POSTINGS_TARGET.min || !keepers.length || !t.target?.length
    ? "the steps in this panel ask for the postings, the keepers and the titles — they are the member's to answer there, not yours. Say in one line that the panel's steps come first, then stop. Do not pick for them; do not ask for a file."
    : !clusters.length
      ? "Part B · clusters — group the target and analog titles above into 2–3 clusters, each axis one of the keepers above, and show the one table."
      : !industries.length
        ? "Part C · industries — the portal's: call run_research with kind \"industries\" (sources[] when the member named one they trust), tell the member it takes a minute or two, ask something useful meanwhile, and end your turn. Never search for growth figures yourself."
        : !industries.some((i) => (i.subSectors ?? []).some((s) => s.confirmed === "Y"))
          ? "the industries are on the page, unconfirmed — ask the member which two or three to keep, first one first; on their answer call update_profile with industries holding those rows in that order, each kept sub-sector with confirmed \"Y\" — the portal keeps its own numbers and links."
        : !companyType
          ? "the company type, in one phrase."
          : "hand over — call update_profile with progress \"complete\".";
  return [
    "Stored on the member's True North page right now — this is current and replaces anything older in this conversation. Read it; never ask the member to upload, re-upload, paste or repeat it:",
    `- postings: ${postings}`,
    `- keepers: ${list(keepers)}`,
    `- titles — target: ${list(t.target)}; analog: ${list(t.analog)}; exclude: ${list(t.exclude)}`,
    `- clusters: ${clusters.length ? clusters.map((c) => `${c.name}${c.fit === "primary" ? " (primary)" : ""}`).join(" · ") : "none yet"}`,
    `- industries: ${industries.length ? industries.map((i) => `${i.name}${(i.subSectors ?? []).some((s) => s.confirmed === "Y") ? " (confirmed)" : ""}`).join(" · ") : "none yet"}`,
    `- company type: ${companyType || "none yet"}`,
    `Next: ${next}`,
  ].join("\n");
}
