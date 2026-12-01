# Triage and the playoff — the flags as cards, the lead skills as a bracket

**Date:** 2026-12-01. **Status:** design of record, built the same day on `feat/coach-playoff` (stacked on the deck,
`docs/UX_COACH_SCORE_DECK.md`, PR #138): `lib/engine/coach/playoff.ts`, `components/coach/Playoff.tsx`, the `playoff` / `played`
notes, the route, Narrative v9, `tests/engine-coach-playoff.test.ts`, `tests/coach-playoff.test.tsx`. One rule settled in the build:
**the lead skills are kept in seed order** (strongest first), and **a pair is the highest unpaired seat against the lowest**, so
the three pairs are the same whoever wins — the bracket the member reads is the bracket code runs. Replaces steps 4–5 of the Narrative prompt's *What you're good at* with two
code-rendered forms in the coach's turn; the rubric, the flags (`skills.ts`), the N7 check and the write path are unchanged.
The journey map already asked for this — `docs/UX_JOURNEY_SCRIPTED_COACH.md` rows 2c (*flags become scripted follow-ups with
two answers*) and 2d (*pairs presented by code; N7 passes by construction*).

**The thing to get right in one sentence.** After the deck, the member knows six seats and three go through; today the coach
argues the flags in prose for several turns and then runs the pairs in chat — the stakes vanish into bubbles. Triage and the
playoff put the six seats on the screen and let the member fill them in eight taps.

---

## 0. What happens after *Send scores* — today and proposed

```
today:     scored table → coach reads six flags back, one turn each (3–6 turns) → "which would you rather be known for?"
           as chat, one pair a turn (~5 turns) → the model writes leadSkills → N7 may fail → fix → competencies
proposed:  scored table → TRIAGE: one card a flag, one decision each → PLAYOFF: three seeded pairs, a bracket →
           code writes leadSkills (N7 by construction) → the coach's next turn opens on competencies, record in hand
```

One fewer model call (the turn after the scores is code's), ~8 taps where there were ~10 turns, and the model never touches a
number or a name. **Code checks, the model converses** (decision 2026-11-16): the flags are already computed in
`skillFlags`; the seats, the pairs and the write are the portal's; the coach argues *afterwards*, reading the record.

Scored against the seven principles as experienced today:

| Principle | The prose flags and the chat playoff | Score |
|---|---|---|
| Hierarchy | A paragraph per flag; the six names scroll away above | 4 |
| Feedback | None — the member cannot see which seats are still open, or that the cut moved | 3 |
| Consistency | The deck showed a ranking and a cut; the next screen forgets both | 4 |
| Colour · Depth · Spacing | The transcript's — fine | 8 |

**5 / 10.** The gap is the same as the deck's was: the work is shown, the game is hidden.

## 1. Triage — one flag, one card, one decision

Every flag `skillFlags` raises becomes a card in the deck's grammar: one bold line that names the skill, at most two answers,
at most one line of text. The card sits in the slot under the live ranking; its answer collapses into the record above.

| Flag (`skills.ts`) | The card | Answers → what code does |
|---|---|---|
| `unproven` — Prove ≤ 2 in the top 6, one card a skill | **Release management** is in your top 6 with nothing to show yet. One result with a number — or it sits out the playoff. | **Here's the number ›** — one line (*6 weeks → 2*) → Prove becomes 4 (*A result with a number*), the row re-ranks, the line rides to the coach · **It sits out** → stays in the table, out of the seats |
| `loved_not_paid` — Love ≥ 4, Pays ≤ 2, in the top 6 | **Teaching** — you'd do it unpaid; the market rarely pays. A passion, not a lead skill. | **Agreed — a passion** → out of the seats · **Keep it in — I know a market ›** — one line, rides to the coach |
| `paid_not_loved` — Pays ≥ 4, Love ≤ 2, in the top 6 | **SQL** pays well and you'd rather not. A lead skill you dislike is a job you'll leave. | **Take it out** → out of the seats · **Keep it in** |
| `tie_at_cut` — ranks 6 and 7 tie | **Excel** and **Figma** tie at 12 on the cut line. Which belongs above it? | two buttons, the names → the pick holds rank 6, the other rank 7, stored |
| `inflated` / `flat` — the scale does not separate | 80% of your numbers are 4 or 5 — the scale isn't separating anything. Which three would you drop first? | pick 3 from the ranked rows → the three sit out |

**Sits out, not deleted.** A skill that sits out keeps its numbers in `skillScores` and its place in the table — it is out of the
*seats*, and the ranking shows it mute with *sits out* beside the total. The seats are the top 6 by rank with the sit-outs
skipped, so rank 7 and 8 come in as seats empty — the member watches it happen in the ranking above the card.

**Rescoring stays with the conversation.** The prompt's *rescore the few they would drop first* was the model's way to make the
scale separate; the triage's answer is a seat decision, not a rescore, so there is no matrix → scores → flags loop inside the
form. The coach may still call `score_matrix` with a shorter list afterwards (the route now merges a subset into the stored
rows instead of replacing them — a defect fixed on the way).

**Cards are scoped to the seats.** A loved-but-unpaid skill at rank 12 is a flag the coach may mention; it is not a seat
decision, so it gets no card. The `unproven`, `loved_not_paid` and `paid_not_loved` cards are raised for skills in the top 6 as
scored; `tie_at_cut` for ranks 6 and 7; `inflated` / `flat` for the whole set. No flags → no triage: the playoff opens at once.

## 2. The playoff — three seeded pairs

The six seats, seeded by rank. The standard bracket — **1 v 6 · 2 v 5 · 3 v 4** — as three cards, each the prompt's own
question, *Which would you rather be known for in your next move?*, and two full-width secondary buttons: the seed, the
name, the four digits in mono, the total. The tap is the answer (`StepSlot`'s solo-pick rule). Three taps, three lead skills.

Written as a rule so it works for fewer than six (the rubric allows three skills): seats in seed order; while more than three
remain, pair the first unpaired seat with the last — the loser leaves. Six seats → the three seeded pairs; five → 1 v 5, 2 v 4,
the third seat has a bye; three or fewer → they are the lead skills, no pairs.

```
┌ panel · 440 ─────────────────────────────────────────┐
│ THE PLAYOFF · SIX SEATS, THREE GO THROUGH            │   ← .section-label; one mute intro line
│                                                      │
│ RANKED                                               │   ← ScoredRows, live: the rows after triage; sit-outs mute
│  1  Release management        5·4·4·4         17     │
│  2  Stakeholder comms         4·5·3·4         16     │
│  …                                                   │
│  5  Teaching                  4·5·3·1  sits out 13   │
│ ─────────────────────────────────────────────────────│   ← the cut
│  7  Excel                     3·2·3·2         10     │   ← in the seats now — Teaching sits out
│                                                      │
│ THE SEATS                                            │   ← the bracket: six rows, seed · name · state
│  1  Release management                      through  │     through = ink semibold · out = mute · the open pair = line-2 dot
│  6  Excel                                   out      │
│  2  Stakeholder comms                       ●        │
│  5  Figma                                   ●        │
│  3  SQL                                              │
│  4  Python                                           │
│ ──────────────────────────────────────────────────── │   ← the slot
│ Which would you rather be known for in your next     │   ← bold, the prompt's question
│ move?                                                │
│ [ 2  Stakeholder comms          4·5·3·4   16 ]       │   ← .btn-secondary, w-full, h-auto, left-aligned
│ [ 5  Figma                      3·4·3·3   13 ]       │
│ ‹ Back                                   Pair 2 of 3 │   ← tertiary · mono mute
└──────────────────────────────────────────────────────┘
```

The last card: *Your three — Release management · Stakeholder comms · Python.* **These are my three** (the panel's one red) ·
*‹ Back*. One send. Code writes `jhg.narrative.leadSkills` spelled as scored (N7 cannot fail), the adjusted `skillScores` (Prove
raised, the tie's ranks), and the coach's next turn receives the **record** as the member's words:

> I scored my 15 skills (table). Triage: Teaching — a passion, sits out. Release management — proof: "cut release time from 6 weeks to
> 2". Playoff: Release management over Excel; Stakeholder comms over Figma; Python over SQL. Lead skills — stored, do not write
> them again: Release management, Stakeholder comms, Python. Go to the competencies.

The prompt (v9) drops steps 4–5 to one line: *the portal runs the triage and the playoff; your next message is the record — read it
back in two lines, then competencies.* The flags the member kept (*I know a market*) are where the coach's conversation earns its keep.

## 3. The record of decisions

The transcript is the record (`docs/UX_SCRIPTED_COACH.md` S3): the member's turn carries `played` and renders as the decisions,
not prose — one line per triage answer (*Teaching — a passion*; *Release management — "6 weeks → 2"*), one per pair (*Release
management over Excel*), then *Lead skills: Release management · Stakeholder comms · Python*. The coach's code turn before it
carries the `playoff` note and one line of text.

## 4. Refactoring UI, applied

| Lever | Decision |
|---|---|
| **Hierarchy** | One decision a screen. The question bold at `text-base` (`text-lg` wide); the two answers are the only buttons; seeds and digits mono mute; the name ink |
| **Feedback** | Two live surfaces above the card, both existing grammar: the ranking (`ScoredRows`, sit-outs mute) and the seats (six rows, state by weight — *through* ink semibold, *out* mute, the open pair a `jh-line-2` dot). A landed decision flashes once (`jh-flash`) |
| **Colour** | One red — *These are my three*. Winners are not green, losers are not red or struck through: they recede |
| **Depth · Motion** | None added; cards replace, nothing slides |
| **Targets** | Answer buttons `min-h-11`, full width; a text answer is one `.field` with Enter or a secondary *Continue* |
| **Keyboard** | 1 / 2 pick the first / second answer on a two-answer card; Enter sends a text line; Esc is the Sheet's |
| **A11y** | The question labels the card (`aria-labelledby`); answers are buttons with the full name; the seats list is an `<ol>` with the state in text, never only in weight |
| **Decided against** | A shot clock or a timer; random pair order (seeding is the fairness, and the member can read why); a 15-comparison round-robin (too many taps for the same three names); a *challenge back* (Back is the undo); a "VS" splash, confetti or a trophy; a rescore loop inside the form (§1); the model writing `leadSkills` or reading the flags before the member has answered them; a second composer on the card |

**Score after: 9 / 10.** The remaining point: a member with no flags and six clear seats gets three cards and a confirm — four
taps — and may feel the coach skipped the argument. The coach's next turn has the record and can still ask *why Python over SQL?*

## 5. Where it lives

| Piece | Where | Rule |
|---|---|---|
| The pure half | `lib/engine/coach/playoff.ts` — `triageCards` (from `skillFlags`), `applyTriage` (Prove → 4, the tie's ranks, the sit-outs), `seatsOf`, `nextPair`, `leadOf`, `parsePlayed`, `playedMessage`, `playedRecap` | Tested like `rubrics.ts`; shared by the route and the panel so the ranking the member watches is the ranking the route stores |
| Transcript notes | `transcript.ts` — `PlayoffNote` on the coach turn (`cards`, `rows`), `PlayedNote` on the member turn (`answers`, `picks`, `lead`, `rows`), the `playoff` stream event, `pendingPlayoffOf` | The same shape as `matrix` / `scored`: a form the coach's turn shows, pending until a member turn answers it |
| The route | `app/api/coach/turn/route.ts` — `scores` for `skills`: write, then emit the `playoff` turn **by code, no model call**; `played` on the body: validate against the pending note, write `skillScores` + `leadSkills` through `applyCoachPatch`, then the model's turn with `playedMessage` as the member's words. Text that arrives while a playoff waits carries the scored table and a one-line note so the model knows where the member is | Never let the model see unanswered flags as a question to ask |
| The panel | `components/coach/Playoff.tsx` (the live ranking, the seats, the card, the record) rendered by `Transcript` where the matrix is; `PlayedRows` for the member turn; `CoachPanel.send` takes `played`; the composer steps to secondary while a playoff waits, as it does for a matrix | One component, the deck's card styles; no route, no Sheet |
| The prompt | `narrative.ts` v9 — step 2.4–2.5 become the one line in §2 | The prompt names what the portal does; it never asks the model to count, rank or pick |
| Rules | `CLAUDE.md` scoring paragraph; `docs/UX_COACH_AGENTIC.md §9` pointer | — |

## 6. A conversation in flight when this ships

Four states a Narrative conversation can be in at deploy; three need nothing:

| State | What happens |
|---|---|
| Listing skills, or the matrix pending | The deck's *Send scores* hits the new route; the playoff opens. Prompt v9 applies from the next turn |
| Past the playoff — the model wrote `leadSkills` under v8 | Step 5 (competencies) is unchanged; N7 still checks the three |
| **Scored under the old flow, lead skills not yet written** — mid-flags or mid-pairs in chat | Nothing would open the playoff (it opens on `scores`) and v9 tells the model not to run the pairs: a dead end. So the route **opens it by code on the member's next message** (`catchUpPlayoff`: `skillScores` stored, `leadSkills` empty, no turn carries `playoff`, the session not complete) with its own line (`PLAYOFF_CATCHUP_LINE`); the member's words on that turn are kept as their turn and ride into the record (`textBeforePlayoff` → *Before the playoff I also said: … — answer that too*) |
| A panel left open through the deploy | The old client ignores the `playoff` event and shows the one-line turn with no form; whatever they type is answered (the route attaches the scored table and a note); the form renders on reload |

## 7. Running it again

Two doors, one form, no new state: **the latest record** in the transcript carries *Run the playoff again ›* (tertiary, shown only while
nothing waits) — the panel sends `playoff: "again"`, the route opens the same form over the skills as stored by code (`openPlayoff`), no
model call; and **the coach has `open_playoff`** (Coach 1 only), for a member who says "let's redo the three" or whose conversation predates
the playoff and has lead skills already — the route shows the form on that turn and the coach ends with one line. Both re-run the triage
too (the flags are recomputed from the stored rows), and the answer rewrites `skillScores` and `leadSkills` as any playoff does. A rescore
through `score_matrix` with a shorter list still opens it as well (§1).

**Companies next.** The same triage shell fits Coach 3's flags (`companyFlags`, `overrideFlags` — *Interest 5 with Access 1: a dream
or a target?*), which the journey map already wants as two-button follow-ups. Not in this PR; the `PlayoffNote` carries a `kind`
so it can be.
