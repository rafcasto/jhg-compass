import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import type { BetaMessageParam } from "../claude";
import type { CoachKey, CoachState } from "./keys";
import type { TranscriptTurn } from "./transcript";
import { transcriptFits } from "./turn";

// users/{uid}/coachSessions/{coach} (docs/UX_COACH.md §7). Two halves of one conversation:
// `turns` is what the member reads (live, owner-readable); `messagesJson` is what Claude
// replays (the API transcript, tool blocks and all, appended whole and never edited so
// the cache and preserved thinking hold). When it outgrows MAX_TRANSCRIPT_BYTES it is
// dropped whole and the next turn starts over from the profile plus a recap of `turns`
// (the document holds 1 MiB). Server-written only.

export interface CoachSession {
  status: CoachState;
  turns: TranscriptTurn[];
  messagesJson: string;
  turnCount: number;
  startedAt: number;
  lastTurnAt: number;
  /** The page the launcher was on when this session started — the tail label's memory. */
  openedOn?: string | null;
  /** The web search's error codes on the coach's last turn — the next turn's operator note carries them; cleared by a clean turn. */
  lastSearchErrors?: string[];
  /** Search errors over the conversation, by code — the admin's count. */
  searchErrors?: Record<string, number>;
  /** The member started this coach past its gate (decision 2026-11-25): the coaches that were not complete then. Every turn's operator note carries them. */
  gateSkipped?: string[];
  /** The scripted steps answered with nothing for the profile to hold (2026-12-01) — a skip (*I don't know yet*) or a review (*Looks right*): this is their mark, `StepContext.recorded`. Goes with the session on Start over. */
  recordedSteps?: string[];
}

const ref = (uid: string, coach: CoachKey) => adminDb().doc(`users/${uid}/coachSessions/${coach}`);

export const emptySession = (now = Date.now()): CoachSession => ({ status: "not_started", turns: [], messagesJson: "[]", turnCount: 0, startedAt: now, lastTurnAt: 0, openedOn: null });

export async function getSession(uid: string, coach: CoachKey): Promise<CoachSession> {
  const snap = await ref(uid, coach).get();
  if (!snap.exists) return emptySession();
  const d = snap.data() as Partial<CoachSession>;
  return { ...emptySession(d.startedAt), ...d, turns: d.turns ?? [], messagesJson: d.messagesJson ?? "[]" };
}

/** The API transcript to replay — empty when there is none, or when the stored one is past the budget (a restart). */
export const messagesOf = (s: CoachSession): BetaMessageParam[] => {
  if (!transcriptFits(s.messagesJson)) return [];
  try { const m = JSON.parse(s.messagesJson); return Array.isArray(m) ? (m as BetaMessageParam[]) : []; } catch { return []; }
};

export async function saveSession(uid: string, coach: CoachKey, next: CoachSession): Promise<void> {
  await ref(uid, coach).set(next);
}

/** A skipped or reviewed scripted step: the session is its only mark (the profile takes no empty answer, a review writes no key). Creates the session document when there is none yet. */
export async function recordStep(uid: string, coach: CoachKey, stepId: string): Promise<void> {
  await ref(uid, coach).set({ recordedSteps: FieldValue.arrayUnion(stepId) }, { merge: true });
}

/** Start over: the transcript goes, the profile stays (docs/UX_COACH.md §7). */
export async function clearSession(uid: string, coach: CoachKey): Promise<void> {
  await ref(uid, coach).delete();
}
