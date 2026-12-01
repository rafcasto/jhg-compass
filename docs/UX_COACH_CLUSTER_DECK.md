# The cluster deck — Part B's clusters as a game the member can see

**Date:** 2026-12-01. **Status:** built the same day, **rolled back the same day** (decision 2026-12-01: too complex, too many clicks — walking
every title in deck A, every cluster in deck B and then the primary came to ~20 taps for twelve titles, more than the table it replaced). The
clusters stay with the conversation (`docs/UX_SCRIPTED_COACH.md`); the code is in the branch's history (`3e860d1`, `0cfa035` on
`fix/step-slot-text-spaces`) if a lighter form is wanted: the `clusters` draft job and `shapeClusters` are sound on their own, and a one-screen
form — the draft's clusters as editable rows with a radio for the primary and the statement filling in — would keep the stakes (§1) at a tap or
two. What the build taught: a cluster's name is a sentence, so the choice must be rows, never segments; and `StepSlot` reset its values on
mount after a child's seed effect (fixed in that commit, reverted with it — re-apply if a step ever seeds its own value).
or code change; companion to `docs/UX_COACH_SCORE_DECK.md` (the form it borrows) and `docs/UX_JOURNEY_SCRIPTED_COACH.md §Part B`
(the plan it completes: *A-draft `clusters` → the member edits in place → picks the one primary*). The rubric, the stored shape
(`jhg.trueNorth.clusters[]`), the checks (T1 · T4) and the derivation (`lib/engine/coach/derive-true-north.ts`) are untouched.

**The thing to get right in one sentence.** Today the member reads a five-column table a model wrote and types "yes"; the deck has
them *place each title themselves*, name the problem it solves, and watch their North Star sentence fill in as they do — the model
proposes, the member decides, code keeps score.

---

## 0. Why

After the titles step the panel hands over to the conversation. The model (Haiku) groups the target and analog titles, prints one
markdown table — *Cluster · Titles · Keepers · Buys · Level* — and asks *which one is primary? Yes, or tell me what to change.*
Scored against the seven principles as experienced in the 440 px panel:

| Principle | The table in the conversation | Score |
|---|---|---|
| Hierarchy | Five columns of equal weight; the cluster's name, its titles and a sentence of prose share one row; nothing is the hero | 4 |
| Spacing | A markdown table wraps every cell at 392 px; *Buys* becomes four lines in a 60 px column | 3 |
| Typography | Table text at 14 px, no `.label`, the most important word (the primary) is not on the screen until typed | 4 |
| Colour | Red budget held (the composer's Send) — by accident, there is nothing else to colour | 8 |
| Depth | None, correctly | 9 |
| Layout | A table is the one form the panel cannot hold; the member scrolls sideways or squints | 3 |
| Feedback | *Yes, or tell me what to change* — a binary on prose (S5 in the journey doc). Nothing shows what the choice *does*: that the primary's level and first title become the North Star role | 2 |

**4.5 / 10.** The gap is not visual polish: the work (grouping twelve titles by the problem they solve) is done by the model and shown
once, and the one decision that matters (the primary) is a word typed into a composer.

Two defects of the form, not the model: a member cannot move one title between clusters without describing the move in prose; and a
model can put a title in a cluster that the member marked *exclude* (the rule is in the prompt, the check is not in code — T4 counts
primaries and caps, it does not check membership).

## 1. The game is already in the data

The stakes exist in code and the member never sees them while deciding:

- **The North Star role** — `goal.role = primary.level + primary.titles[0]`, `goal.seniority = primary.level`
  (`deriveTrueNorth`, checked by T1). Pick a different primary, change its level or reorder its titles, and the sentence on the True
  North page changes. *That is the game.* The deck shows the sentence filling in live: *In 60 days, I'm working as **Senior Delivery
  Lead**, in …*
- **Coverage** — every stored posting has a title; a cluster's weight is the postings its titles cover. Code can say *Ship on time ·
  9 of 15 postings* and rank the clusters by it. The member may still pick a lighter cluster as primary — the weight is a fact under
  the thumb, never a verdict.
- **Each cluster becomes a target role** on the page (`personalization.targetRoles[]`: archetype · axes · buys) and its titles feed the
  Scout's watchlist. The member is building the rows the agents read.

No points, no streaks, no confetti: the sentence and the coverage are the real game; anything added beside them would be a fake one and
would want a colour the red budget does not have (the §1 rule of the score deck).

## 2. The shape of the work — three decks, one write

Twelve titles × (which cluster · what problem · which keepers · what the employer buys · what level · which is primary) is the same
"sixty decisions on one screen" the skills matrix was. Split by decision:

| Deck | One card = | One decision | Ends when |
|---|---|---|---|
| **A · Place the titles** | a target or analog title, with *in 4 postings* and the three keepers its postings repeat most | *which cluster?* — one segment per cluster, plus *New ›* | every title is placed |
| **B · Name the clusters** | a cluster: its titles (most-posted first, by code), its coverage | the **name** (the problem, not a title) · the **keepers** that belong (toggles over the member's keepers) · **buys** (one line) · **level** (segments over the levels the titles carry) | every cluster is complete |
| **C · The primary** | the clusters as a ranked list, the North Star sentence above | *which one is primary?* — one tap | one is chosen |

The **draft job** (`clusters`, planned in the journey doc) runs *before deck A* and seeds every card: the title's suggested cluster,
each cluster's suggested name, axes, buys and level. A card that arrives complete shows *Next ›* and is kept as it is — the companies-deck
rule (*agree or change*, `docs/UX_COACH_COMPANY_SCORING.md §4`). Without the draft (no key, job failed) the decks still work: deck A's
only segment is *New ›*, deck B's name field is empty — slower, never blocked. The model's only words in the whole step are the cluster
names and the *buys* sentences, and both are editable in the field they land in.

## 3. The anatomy

```
┌ panel · 440 ─ deck A · Place the titles ───────────────┐
│ PART B · WHAT THE MARKET POSTS · 2 / 3                 │   ← the Part line, as every step
│ Which problem is each title hired to solve?            │   ← the step's one question, bold
│ The portal grouped them by what the postings repeat —  │   ← help, mute, ≤ 2 lines
│ move any title you see differently.                    │
│                                                        │
│ YOUR ROLE MAP                                          │   ← .section-label; the live grouping (deck A's "Ranked so far")
│ Ship on time · 9 of 15 postings                        │     cluster name (ink) · coverage (mono mute) — a code fact
│   Delivery Lead · Head of Delivery                     │     its titles, text-sm; each a button → reopens the title's card
│ Fix the process · 4 of 15                              │
│   Programme Manager                                    │
│ ──────────────────────────────────────────────────────  │   ← border-t: the slot
│ Release Manager                            in 2 postings│   ← the card: name text-lg semibold; count mono mute
│ release management · stakeholder comms · on-call       │   ← its top keepers, text-xs mute (what the postings say about it)
│ [ 1 · Ship on time ] [ 2 · Fix the process ] [ New › ] │   ← one radio group: a 44 px segment a cluster + New
│ Suggested: Ship on time                                │   ← the draft's suggestion as the anchor line; empty: "No suggestion"
│                                                        │
│ ‹ Back   Skip for now                           Next › │   ← Next only on a placed card (arrived complete)
│ ▪▪▪▪▪▫▫▫▫▫▫▫                                           │   ← progress track, one segment a title
│ 5 of 12 placed                                         │
└────────────────────────────────────────────────────────┘
```

*New ›* is the last segment: tapping it opens one `.field` in the card — *What is the employer hiring to solve?* placeholder *Ship on
time* — and *Add* places the title in the new cluster. A fourth cluster is allowed (cap 8), with the one line the prompt already has
when a member over-selects: *Staying open to everything reads as clear about nothing.*

```
┌ deck B · Name the clusters ────────────────────────────┐
│ Name each group by the problem it solves.              │
│                                                        │
│ YOUR ROLE MAP                                          │   ← the completed clusters land here with ✓, name · coverage
│ ✓ Ship on time · Senior · 9 of 15                      │
│ ──────────────────────────────────────────────────────  │
│ Fix the process                               4 of 15 │   ← the card: the cluster's name as the hero (it is the field below)
│ Programme Manager · Transformation Lead                │   ← its titles, most-posted first (code), read-only here
│                                                        │
│ NAME — THE PROBLEM, NOT A TITLE                        │   ← .label
│ [ Fix the process                                   ]  │   ← .field, the draft's name pre-filled; counter 80
│ KEEPERS THAT BELONG                                    │
│ ( stakeholder management ) ( change management )       │   ← toggles over the member's 3–5 keepers only — never typed
│ ( agile delivery )                                     │
│ WHAT THE EMPLOYER BUYS                                 │
│ [ Order in a programme that has lost it            ]   │   ← .field one line, draft pre-filled, counter 200
│ LEVEL — AS THE POSTINGS WRITE IT                       │
│ [ Senior ] [ Lead ] [ Head of ] [ Other… ]             │   ← segments over the levels found in this cluster's titles (code)
│                                                        │
│ ‹ Back                                          Next › │
│ ▪▫▫                                                    │
│ 1 of 3 named                                           │
└────────────────────────────────────────────────────────┘
```

```
┌ deck C · The primary ──────────────────────────────────┐
│ Which one is your North Star?                          │
│ The primary's level and first title become your role   │
│ on the page. The others stay as target roles.          │
│                                                        │
│ In 60 days, I'm working as Senior Delivery Lead …      │   ← the statement, text-base, the role in semibold; fills on the tap
│                                                        │
│ ( • ) Ship on time · Senior Delivery Lead   9 of 15    │   ← one radio group, a row a cluster (the ranked list as radios)
│ (   ) Fix the process · Lead Programme Mgr  4 of 15    │
│ (   ) Keep the lights on · Release Manager  2 of 15    │
│                                                        │
│ ‹ Back                                   [ Continue ]  │   ← the panel's one red; disabled until a primary is chosen
└────────────────────────────────────────────────────────┘
```

**One step, one write.** The three decks are one scripted step (`clusters`, kind `deck`) whose value is `clusters[]` complete; its
`patch` writes `jhg.trueNorth.clusters` whole, and `deriveTrueNorth` fills `goal.role · goal.seniority · personalization.targetRoles ·
watchlist` on the same write — the page shows the North Star the moment Continue lands. Nothing in the write is new.

## 4. The mechanics

| Mechanic | What happens | Why it is allowed |
|---|---|---|
| **The land (A)** | The tap places the title under its cluster in *Your role map* with `jh-flash`; the cluster's coverage recounts; the next open card takes the slot. *Nothing moves* — `StepSlot`'s rule | Coverage is arithmetic over stored postings; the flash is the panel's one microinteraction |
| **The stake (A)** | A placed card's anchor line reads *Ship on time · 9 of 15 postings*; an open card reads the draft's suggestion. Deck C's rows carry the coverage | Honest counts, a sentence, never a colour |
| **The keepers under the thumb (A)** | The card shows the three keepers the title's own postings repeat most (`phraseCounts` over the postings with that title) — the grouping evidence | Code over stored phrases; the model never says it |
| **Agree or change (A, B)** | A card seeded by the draft shows *Next ›* and is kept as it is; a changed segment or field is simply the member's | `docs/UX_COACH_COMPANY_SCORING.md §4`; no `override` needs recording — clusters are the member's, not scored |
| **New › (A)** | Opens one field in the card; *Add* creates the cluster and places the title. The name is editable again in deck B | Cap 8 in `CAPS`; the over-select line is the prompt's |
| **Keepers as toggles (B)** | Only the member's stored keepers can be axes — the T-rules' *every axis is one of their keepers*, by construction | The rule leaves the prompt and becomes the control |
| **Level as segments (B)** | Code lists the levels the cluster's titles carry (*Senior*, *Lead*, *Head of*, *Principal*, *Director*…, by prefix match against a short table), most frequent first; *Other…* opens a field | `JhgPosting` has no level field — the title string is the only source; the draft's level is the pre-selected segment |
| **The statement (C)** | The True North sentence from `trueNorthText`, the role in semibold, recomputed on every tap from `level + titles[0]` of the chosen row — the same formula `deriveTrueNorth` will run | One template (CLAUDE.md "One statement"); the preview is `derivePay`-style pure code |
| **Back · Change** | *‹ Back* steps to the previous card and, on the first card of a deck, to the previous deck; a title in the role map reopens its card; a cluster row in deck C reopens its deck-B card | S7: no form you cannot go back in |
| **Skip for now (A)** | Sends a title to the back; hidden on the last open card. Deck B has no skip — every cluster needs its four fields | A title cannot be left unplaced: the write takes the list whole |
| **The wait** | The draft job runs as the step opens: the `JobStatus` line *● Grouping your titles* in the slot, deck A under it the moment the result lands (or on *Start without a draft* after 20 s) | S4: the same grammar as a research job; never a blank wait |
| **Membership by construction** | Deck A only deals target and analog titles; an excluded title is never a card | The prompt's rule becomes impossible to break; T4 need not learn it |

## 5. Refactoring UI, applied

| Lever | Decision |
|---|---|
| **Hierarchy** | One hero a screen: the title (A), the cluster's name (B), the statement (C) at `text-lg` semibold (`text-xl` wide). Labels `.label`; counts mono mute; suggestions `text-xs` mute. The table's five equal columns become one decision in ink and four facts in grey |
| **Spacing** | The scale only: 16 px between fields, 8 px label → control → anchor, the slot opens with a `border-t` and 16 px; the role map sits 16 px above it. Two lines of help at most |
| **Typography** | Segments `font-display text-sm font-semibold` (the `Segmented` recipe); a cluster name is a sentence case `.field`, never uppercase; the *buys* line is a full sentence in its own field, never a truncated cell |
| **Colour** | Grayscale: mist track, white pill, ink / mute text, `jh-line-2` for the current segment of the progress track. Red: *Continue* in deck C and a validation line, nothing else. The statement's role is **semibold ink**, not red — the red budget is the panel's one Continue |
| **Depth** | None added; the slot's `border-t` is the only line |
| **Layout** | Left-aligned throughout; the statement is a sentence in a paragraph, not a centred hero. Wide (§11): deck B's four fields two by two (`sm:grid-cols-2`), the role map one line a cluster |
| **Targets** | Segments `h-11`; at 392 px three clusters + *New* ≈ 90 px each. A fourth cluster makes five segments ≈ 72 px — still over 44 |
| **Motion** | `jh-flash` on the landed row only; none under `prefers-reduced-motion`. Deck → deck is a content swap in the same slot — *nothing moves* |
| **A11y** | A `fieldset` + `legend` a group (*Release Manager: cluster*), native radios `sr-only` with the cluster name as the label and the digit as the key; the role map's rows are buttons named *Change Release Manager*; the statement is `aria-live="polite"` so a screen reader hears the role change; progress is a `progressbar`; the status line `role="status"` |
| **Empty states** | No draft: deck A reads *No suggestion yet — place it, or tap New ›*; no keepers at all cannot happen (the keepers step is before). One title only: deck A is one card, deck B one cluster, deck C one radio pre-checked with the line *One cluster is fine — the North Star is this one* |
| **Decided against** | Drag and drop (kills keyboard and screen readers; the segment is the drop); a matrix titles × clusters (the sixty-cell grid again); accept / reject on the draft (S5 — the draft lands *in the fields*); scoring clusters 1–5 (clusters are not ranked by a rubric, coverage is the only honest number); a colour per cluster (four colours in a one-red system); auto-picking the primary from coverage (code must not choose — T4 counts, the member decides); letting the member type a keeper (it must be one of theirs); sliding cards between decks (*nothing moves*) |

**Score after, on paper: 9 / 10** — hierarchy 9 · spacing 9 · typography 9 · colour 9 · depth 9 · layout 9 · feedback 9. The remaining
point is deck A's length for a member with 12 titles and a good draft: twelve *Next ›* taps to agree with everything. The companies-deck
answer applies — a *Keep the rest ›* on the first card the member leaves unchanged, accepting every remaining suggestion in one tap —
and it is one write either way. Build it only if a member reports the twelve taps.

## 6. What this changes, and what it does not

| | Today | With the deck |
|---|---|---|
| Who groups the titles | the model, once, in prose | the model proposes (draft job), the member places each title |
| Who names the problem | the model | the model proposes, the member edits in the field |
| Which keepers belong | the model picks from the keepers (rule in the prompt) | the member toggles — only their keepers exist as controls |
| The level | the model, "as the postings write it" | code lists the levels the titles carry; the member taps; *Other…* |
| The primary | typed into a composer | one radio; the statement fills in as it is tapped |
| The wait | 5–15 s of a thinking indicator, then a wall of table | *● Grouping your titles* in the slot, then the first card |
| Membership rule | prompt | impossible to break (excluded titles are never dealt) |
| The write | `update_profile` from the model after "yes" | `/api/coach/step` → `applyCoachPatch`, the same derivation |
| Haiku's part | prose, table, judgement about the primary | names and *buys* sentences in a structured draft — the smallest job it has |

Part C (industries, company type, hand-over) stays with the conversation until its research job exists — unchanged by this pass.

## 7. Decisions needed before building

1. **Seed from a draft job, or start empty?** Recommended: the draft (one structured call, no search, `job:clusters`; input = target
   + analog titles with counts, keepers, the postings' phrases; output = clusters with name · titles · axes · buys · level). It is the
   journey doc's plan and it turns twelve decisions into twelve confirmations. Starting empty is the fallback when the job fails.
2. **Deck B's level source.** `JhgPosting` carries no level; the proposal reads the level from the title string by a short prefix
   table (*Senior · Lead · Head of · Principal · Director · Manager · Junior*) and lets the draft pre-select. Accept, or add a `level`
   to the postings job's output (one more field for the sourcing adapters to fill — Adzuna and Careerjet do not return it).
3. **Three decks in one step, or three steps?** Recommended: one step with three decks — one write, one *Change ›* in the transcript
   (*Clusters: Ship on time (primary) · Fix the process · Keep the lights on*). Three steps would write partial clusters and the
   derivation would run on incomplete input between them.
4. **The transcript block.** The record of decisions reads the stored clusters — *Ship on time (primary) · Senior Delivery Lead · 9 of
   15 · Fix the process …* — and *Change ›* reopens deck C by default (the cheapest change), with *Back* into B and A. Confirm.

## 8. Files, when approved

`lib/engine/coach/script/true-north.ts` (the `clusters` step, kind `deck`, after `titles`; its `fields`, `validate`, `patch`,
`summary`; `levelsOf(titles)` and `coverageOf(cluster, postings)` pure and tested) · `components/coach/ClusterDeck.tsx` (the three
decks over one `clusters[]` value; `BucketDeck` is the model for A, deck B is `StepSlot`'s fields grammar in a card, deck C is a
radio list with the statement from `lib/goal.ts`) · `lib/engine/handlers/clusters.ts` + `lib/engine/research/clusters.ts` +
`lib/engine/prompts/clusters.ts` (the draft job; `ENGINE_JOB_TYPES`, `ENGINE_JOB_LABELS`) · `lib/engine/coach/prompts/true-north.ts`
(v8: Part B leaves the prompt; the conversation starts at Part C) · `lib/engine/coach/state-note.ts` (*Next:* skips clusters) ·
`tests/coach-cluster-deck.test.tsx` · `tests/engine-coach-script.test.ts` · pointers in `docs/UX_SCRIPTED_COACH.md §3`, `CLAUDE.md`.
