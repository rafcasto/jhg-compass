# The scoring deck — one row at a time, the ranking live

**Date:** 2026-12-01. **Status:** built on `feat/coach-haiku` (`components/coach/ScoreMatrix.tsx`, `tests/coach-score-matrix.test.tsx`).
Revises the *form* of the scoring matrix only; the rubric, the write and the flags of `docs/UX_COACH_AGENTIC.md §9–§10` and the
evidence of `docs/UX_COACH_COMPANY_SCORING.md` are untouched. Refactoring UI applied through the existing system
(`docs/UX_AUDIT_COMPASS_TABS.md §0`), scored before and after.

**The thing to get right in one sentence.** The matrix asked for sixty decisions on one screen with the scale hidden inside sixty
lists; the deck asks for four, with the scale under the thumb, and shows the one thing that makes the decisions worth making —
the ranking building towards the cut.

---

## 0. Why

Fifteen skills × four native selects (`§9`, revised `2026-11-26`) read as 36–60 chores: every row the same weight, nothing to
look at first, the anchors a click away, and the only feedback a mono *9 of 15 scored*. The revision that opened the legend
above the grid got the surface to 8.5 on paper and it still felt heavy in use; its own last line kept *axis-at-a-time passes*
as the next step. Scored against the seven principles as experienced, not as drawn:

| Principle | The grid | Score |
|---|---|---|
| Hierarchy | Every row equal; the name is the only ink, sixty times | 5 |
| Spacing | Disciplined — the one thing it got right | 9 |
| Typography | The anchors truncate in a 5 rem select; the scale is read per cell | 6 |
| Colour | Red budget held; empty / filled selects told apart by ink | 8 |
| Depth | None, correctly | 9 |
| Layout | A 60-cell sheet in a 392 px lane; forty companies are a scroll with a sticky header | 6 |
| Feedback | A count. Nothing says what the scores *do* | 4 |

**7 / 10.** The gap is not visual — it is that the form shows the work and hides the game.

## 1. The game is already in the rubric

`RUBRICS.skills.cutLine` reads *the top 6 go to the playoff*; `RUBRICS.companies` *ranks 1–10 become your Top 10*. The stakes
exist in code; the member never saw them while scoring. So: no points, badges, streaks, timers or confetti — those would be a
second, fake game beside the real one, and every one of them wants a colour the red budget does not have. The deck makes the real
game visible and nothing else.

## 2. The anatomy

```
┌ panel · 440 ─────────────────────────────────────────┐
│ SCORE YOUR SKILLS · 1–5                              │   ← .section-label; one mute intro line
│ One skill at a time. Tap a number on each line — the │
│ fourth lands it in the ranking. Type 1–5 to go faster│
│                                                      │
│ RANKED SO FAR                                        │   ← ScoredRows, live: rankRows over the scored rows
│  1  Release management        5·4·4·4         17     │     each row a button → reopens its card
│  2  Stakeholder comms         4·5·3·4         16     │   ← the row that just landed: jh-flash, 600 ms
│  …                                                   │
│ ─────────────────────────────────────────────────────│   ← the cut, drawn once rank cut+1 exists; cutLine under
│  7  Excel                     3·2·3·2         10     │
│                                                      │
│ ──────────────────────────────────────────────────── │   ← border-t jh-line: the slot
│ Python                                        — / 20 │   ← the card: name text-lg semibold ink; total mono, fills on the 4th tap
│ Top 6 starts at 12 — Excel holds the last place.     │   ← the stake, mute (once the cut is in play)
│                                                      │
│ GOOD AT IT                                           │   ← .label
│ [ 1 ][ 2 ][ 3 ][ 4 ][ 5 ]                            │   ← one radio group an axis: five 44 px segments, mist track, white pill
│ 3 · Solid, unsupervised                              │   ← the chosen anchor; empty reads "1 Beginner … 5 Among the best I know"
│ LOVE IT                                              │
│ [ 1 ][ 2 ][ 3 ][ 4 ][ 5 ]                            │
│ CAN PROVE IT                                         │
│ [ 1 ][ 2 ][ 3 ][ 4 ][ 5 ]                            │
│ MARKET PAYS                                          │
│ [ 1 ][ 2 ][ 3 ][ 4 ][ 5 ]                            │
│                                                      │
│ ‹ Back   Skip for now                       Next ›   │   ← tertiary text · tertiary text · .btn-secondary (a scored card only)
│ ▪▪▪▪▪▪▫▫▫▫▫▫▫▫▫                                      │   ← progressbar: one 4 px segment a row, ink done · line-2 current · line open
│ 6 of 15 scored                      [ Send scores ]  │   ← mono mute status · .btn-primary — the panel's one red, as before
└──────────────────────────────────────────────────────┘
```

**One component, one write.** `ScoreMatrix` keeps its props, its module-level draft map and its `onSubmit(MatrixRow[])`; the route,
`parseRows`, `applyCoachPatch`, the stored shape and the flags do not know the form changed. *Scored once* (§9) still holds: the deck
changes the entry, not the write. `ScoredRows` grows three optional props — `title`, `highlight`, `onOpen` — and is otherwise the
member's scored turn as before.

## 3. The mechanics

| Mechanic | What happens | Why it is allowed |
|---|---|---|
| **The land** | The tap that completes a row re-ranks it into *Ranked so far* with `jh-flash` and the next open card takes the slot. No slide, no fade — `StepSlot`'s rule, *nothing moves* | `rankRows` is code; the flash is the one microinteraction the panel already has (§6) |
| **The stake** | A scored card says *#3 of 9 so far*; an open card, once `cut` rows are scored, says *Top 6 starts at 12 — Excel holds the last place* | Honest arithmetic from the live ranking; a sentence, never a colour |
| **The anchor under the thumb** | Each axis shows its chosen anchor in one mute line; empty, the scale's two ends | The scale is read where the decision is made — the §9 revision's goal, finished |
| **Agree or change** | A card that arrives complete (all four suggested, companies) shows *Next ›* and is kept as is; a changed segment rides the row as an `override` | `docs/UX_COACH_COMPANY_SCORING.md §4`, unchanged — the deck makes the 40-card pass one tap a card |
| **Keys** | A digit on a group scores it and moves focus to the next axis; the fourth digit lands the row and focus goes to the new card's first axis — four keystrokes a skill. Arrow keys inside a group are the radio's own | The native select's fast path (§9 E), kept and made visible |
| **Back · Change** | *‹ Back* steps to the previous card; a tap on a ranked row reopens its card (S7 of the scripted coach: no form you cannot go back in) | A reopened card re-ranks on a change and stays open — Next › leaves it |
| **Skip for now** | Sends the card to the back of the deck; hidden on the last open card. *Send scores* stays locked until every row is scored (`parseRows` rejects a gap) | Reduces the stuck-on-one feeling without a hole in the stored table |
| **Finished** | With no open card the slot reads *All 15 scored — tap a row above to change it, or send* | The red is still only *Send scores* |

## 4. Refactoring UI, applied

| Lever | Decision |
|---|---|
| **Hierarchy** | One hero a screen: the name at `text-lg` semibold (`text-xl` wide). Axis labels `.label`, anchors `text-xs` mute, the total mono — mute until it fills, then ink semibold. The ranking is `ScoredRows` as everywhere else |
| **Spacing** | 16 px between axes; 8 px label → track → anchor; the slot opens with a `border-t` and 16 px; the ranking sits 16 px above it |
| **Typography** | A segment is `font-display text-sm font-semibold` — the `Segmented` recipe; the anchor is a full sentence, never truncated |
| **Colour** | Grayscale: mist track, white pill, ink / mute text, `jh-line-2` for the current segment of the progress track. Red: *Send scores* and an error line, as before. Focus ring `jh-red/15` from `.field` |
| **Depth** | None added |
| **Targets** | Five `h-11` (44 px) segments a row — at 392 px ≈ 72 px each; 60 taps become 4 at a time, which is why five-dot targets fit now and did not in the grid |
| **Motion** | `jh-flash` on the landed row only; none under `prefers-reduced-motion` |
| **Wide (§11)** | Same card in the `max-w-2xl` column, the four axes two by two (`sm:grid-cols-2`); the ranking one line a row above it |
| **A11y** | `fieldset` + `legend` a group (*Good at it, group*), native radios (`sr-only`) with the digit as the name and the anchor as `title`; the ranking rows are buttons named *Change Python*; the track is a `progressbar` with the count; the status line is `role="status"` |
| **Decided against** | Five-star glyphs (ambiguous, colour-hungry); a swipe (kills keyboard and screen readers); sliding cards (*nothing moves*); a countdown or a streak; pairwise "which is better?" (changes the stored shape — the rubric is four numbers a row); a second grid view behind a toggle (two renderings of one form, the thing the coach docs forbid); auto-advance on a card that *arrives* complete (would skip every suggested company unseen) |

**Score after: 9 / 10.** The remaining point is the forty-company deck: a 40-tap *Next ›* pass is one tap a card but still forty
taps; a *Keep the rest ›* on the last changed card — one button that accepts every untouched suggestion — is the next step if a
member reports it, and it would still be one write.

## 5. Files

`components/coach/ScoreMatrix.tsx` (the deck; `ScoredRows` `title · highlight · onOpen`) · `components/coach/Transcript.tsx`
and `CoachPanel.tsx` (the docked *Expand for more room* hint is gone — the card needs no room) · `tests/coach-score-matrix.test.tsx`.
Pointers added in `docs/UX_COACH_AGENTIC.md §9`, `docs/UX_COACH_COMPANY_SCORING.md §4` and `CLAUDE.md`.
