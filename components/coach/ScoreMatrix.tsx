"use client";

import { useEffect, useRef, useState } from "react";
import { byRank, maxTotal, rankRows, rubricOf, type MatrixOverride, type MatrixRow, type RubricKind, type ScoredRow } from "@/lib/engine/coach/rubrics";
import type { CompanyEvidence } from "@/lib/engine/coach/evidence";
import { readConnectionsFile, type ConnectionsAttachment } from "./document";

// The scoring deck (docs/UX_COACH_SCORE_DECK.md; the rubric and the write in docs/UX_COACH_AGENTIC.md §9–§10): the one
// form the transcript carries, for any rubric in the registry — one row at a time. The coach's turn puts the deck in
// front of the member; a card is one row: its name as the hero, four 1–5 rows (one radio group an axis, five 44 px
// segments on a mist track, the chosen anchor read under the row — the scale lives where the thumb is, never inside a
// list), the total filling on the fourth tap. The fourth tap lands the row in the ranking above the card — the same
// `ScoredRows` the member's turn shows, ranked live by `rankRows`, the cut drawn once the rubric's cut is passed, the
// row that just landed on `jh-flash` — and the next card takes the slot. Nothing slides. ‹ Back, Skip for now, a tap on a
// ranked row to reopen it. The scores are still sent once (`Send scores`, the panel's one red) — the deck changes the
// entry, not the write: the same `MatrixRow[]` goes to the same route.
//
// With evidence (docs/UX_COACH_COMPANY_SCORING.md §4): the portal pre-selects the segments it can read and puts its
// reasons under the company's name; a card that arrives complete is agree-or-change — Next › keeps it, a changed segment
// rides the row as an override. The draft survives a re-show (the deck is shown again once Connections.csv lands) through
// a module-level map keyed by the rows; the deck reopens on the first unscored card.

type Draft = Record<string, (number | undefined)[]>;
const DRAFTS = new Map<string, Draft>();
const draftKey = (kind: string, items: readonly string[]) => `${kind}:${items.join("|")}`;

export default function ScoreMatrix({ kind, items, meta, evidence, suggested, connections, onSubmit, onConnections, disabled = false, wide = false }: {
  kind: RubricKind;
  items: readonly string[];
  /** A mute line under a card's name — `meta[i]` for `items[i]`; "" or missing for none. Not shown when `evidence` is. */
  meta?: readonly string[];
  /** The portal's evidence per row (companies): suggestions with their reasons, context for the member's axes. */
  evidence?: readonly CompanyEvidence[];
  /** The cells the portal pre-filled per row, in axis order; null = the member's. */
  suggested?: readonly (readonly (number | null)[])[];
  /** How many connections matched — null when none are on file. */
  connections?: { total: number; matched: number } | null;
  onSubmit: (rows: MatrixRow[]) => void;
  /** The member adds Connections.csv from the header; the deck is re-shown with Access suggested. */
  onConnections?: (c: ConnectionsAttachment) => void;
  disabled?: boolean;
  /** The panel is expanded: the four axes sit two by two. */
  wide?: boolean;
}) {
  const r = rubricOf(kind);
  const key = draftKey(kind, items);
  const suggestedFor = (item: string): readonly (number | null)[] => suggested?.[items.indexOf(item)] ?? r.axes.map(() => null);
  const seeded = (): Draft => {
    const kept = DRAFTS.get(key) ?? {};
    const d: Draft = {};
    for (const item of items) {
      const s = suggestedFor(item);
      d[item] = r.axes.map((_, i) => kept[item]?.[i] ?? (s[i] ?? undefined));
    }
    return d;
  };
  const [draft, setDraft] = useState<Draft>(seeded);
  // Suggestions that arrive later (Access, once the connections land) fill cells the member has not touched.
  const touched = useRef<Set<string>>(new Set());
  useEffect(() => {
    setDraft((d) => {
      const next: Draft = { ...d };
      for (const item of items) { const s = suggestedFor(item); next[item] = r.axes.map((_, i) => (touched.current.has(`${item}:${i}`) ? d[item]?.[i] : (s[i] ?? d[item]?.[i]))); }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggested]);
  useEffect(() => { DRAFTS.set(key, draft); }, [key, draft]);

  const row = (item: string, d: Draft = draft) => d[item] ?? [];
  const completeIn = (item: string, d: Draft) => r.axes.every((_, i) => typeof row(item, d)[i] === "number");
  const complete = (item: string) => completeIn(item, draft);
  const totalOf = (item: string) => (complete(item) ? row(item).reduce<number>((n, v) => n + (v ?? 0), 0) : null);

  // The deck: the rows in the order they are asked (Skip for now sends one to the back); the cursor is the card in the
  // slot, null once every row is scored and the member has nothing left to answer.
  const [deck, setDeck] = useState<string[]>(() => [...items]);
  const firstOpen = (d: Draft, order: readonly string[], after = -1): number | null => {
    for (let i = after + 1; i < order.length; i++) if (!completeIn(order[i], d)) return i;
    for (let i = 0; i <= after && i < order.length; i++) if (!completeIn(order[i], d)) return i;
    return null;
  };
  const [cursor, setCursor] = useState<number | null>(() => firstOpen(seeded(), items) ?? (items.length ? 0 : null));
  const current = cursor === null ? null : deck[cursor];
  // The row that just landed in the ranking, and a tick so the same row landing twice flashes twice.
  const [landed, setLanded] = useState<{ item: string; tick: number } | null>(null);
  const advanced = useRef(false);
  const axisRefs = useRef<(HTMLFieldSetElement | null)[]>([]);
  const focusAxis = (i: number) => { const fs = axisRefs.current[i]; (fs?.querySelector<HTMLInputElement>("input:checked") ?? fs?.querySelector<HTMLInputElement>("input"))?.focus(); };
  useEffect(() => { if (advanced.current) { advanced.current = false; focusAxis(0); } }, [cursor]);

  const advance = (d: Draft, from: number) => { advanced.current = true; setCursor(firstOpen(d, deck, from)); };
  const set = (item: string, i: number, v: number) => {
    touched.current.add(`${item}:${i}`);
    const next: Draft = { ...draft, [item]: r.axes.map((_, k) => (k === i ? v : row(item)[k])) };
    setDraft(next);
    // The fourth tap lands the row and the next card takes the slot; a change to a scored row re-ranks it in place.
    if (completeIn(item, next)) {
      setLanded((l) => ({ item, tick: (l?.tick ?? 0) + 1 }));
      if (!complete(item) && cursor !== null) advance(next, cursor);
    }
  };
  const skip = () => {
    if (cursor === null) return;
    const rest = deck.filter((_, i) => i !== cursor);
    const nextDeck = [...rest, deck[cursor]];
    setDeck(nextDeck);
    advanced.current = true;
    setCursor(firstOpen(draft, nextDeck, cursor - 1));
  };
  const back = () => { if (cursor === null) setCursor(deck.length - 1); else if (cursor > 0) setCursor(cursor - 1); };
  const open = (item: string) => setCursor(deck.indexOf(item));

  const done = items.filter(complete).length;
  const allDone = done === items.length;
  const ranked = byRank(rankRows(items.filter(complete).map((item) => ({ item, values: row(item).map((v) => v!) })), r));
  const submit = () => {
    if (!allDone || disabled) return;
    DRAFTS.delete(key);
    onSubmit(items.map((item) => {
      const values = row(item).map((v) => v!);
      const s = suggestedFor(item);
      const overrides: MatrixOverride[] = r.axes.flatMap((a, i) => (s[i] !== null && s[i] !== values[i] ? [{ axis: a.key, from: s[i]! }] : []));
      return { item, values, ...(overrides.length ? { overrides } : {}) };
    }));
  };
  const max = maxTotal(r);
  const assisted = !!evidence?.length;

  // The connections file, from the header.
  const file = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const takeConnections = async (f: File | undefined) => {
    setFileError(null);
    if (!f || !onConnections) return;
    const res = await readConnectionsFile(f);
    if (res.ok) onConnections(res.connections); else setFileError(res.error);
    if (file.current) file.current.value = "";
  };

  const header = assisted
    ? connections
      ? <>All four are suggested from what is on file — the postings and growth sources, your True North, your scored skills, and your {connections.total.toLocaleString()} LinkedIn connections ({connections.matched} {connections.matched === 1 ? "company has" : "companies have"} one). Change any you know better; Next keeps a card as it is.</>
      : <>All four are suggested from what is on file — the postings and growth sources, your True North and your scored skills; Access is a guess until you add your LinkedIn connections. Change any you know better; Next keeps a card as it is.</>
    : <>One {r.item} at a time. Tap a number on each line — the fourth lands it in the ranking. Type 1–5 to go faster.</>;
  const suggestedLine = assisted && <p className="text-sm text-jh-mute">Suggested numbers come from your postings, each company&apos;s growth source and your connections — change any you disagree with; the changed ones are shown to your coach.</p>;

  // The card's one mute line of stakes: a scored row's place; an open row's price of admission once the cut is in play.
  const stake = (item: string): string | null => {
    if (complete(item)) { const s = ranked.find((x) => x.item === item); return s ? `#${s.rank} of ${ranked.length} so far` : null; }
    if (ranked.length < r.cut) return null;
    const last = ranked[r.cut - 1];
    return `Top ${r.cut} starts at ${last.total} — ${last.item} holds the last place.`;
  };

  const card = (item: string) => {
    const total = totalOf(item);
    const idx = items.indexOf(item);
    const ev = evidence?.[idx];
    const line = !ev ? meta?.[idx]?.trim() : undefined;
    const s = stake(item);
    return (
      <div className="space-y-4" data-card>
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className={`min-w-0 font-semibold leading-snug text-jh-ink ${wide ? "text-xl" : "text-lg"}`}>{item}</p>
            <span className={`shrink-0 font-mono text-xs ${total === null ? "text-jh-mute" : "font-semibold text-jh-ink"}`} aria-live="polite">{total === null ? `— / ${max}` : `${total} / ${max}`}</span>
          </div>
          {line && <p className="text-xs text-jh-mute">{line}</p>}
          {ev && <EvidenceBlock evidence={ev} suggested={suggestedFor(item)} axes={r.axes.map((a) => a.key)} />}
          {s && <p className="text-xs text-jh-mute" data-stake>{s}</p>}
        </div>
        <div className={wide ? "grid gap-x-6 gap-y-4 sm:grid-cols-2" : "space-y-4"} data-axes>
          {r.axes.map((a, i) => {
            const v = row(item)[i];
            return (
              <fieldset key={a.key} ref={(el) => { axisRefs.current[i] = el; }} disabled={disabled} className="min-w-0 disabled:opacity-60"
                onKeyDown={(e) => { const n = Number(e.key); if (Number.isInteger(n) && n >= 1 && n <= 5) { e.preventDefault(); set(item, i, n); focusAxis(i + 1); } }}>
                <legend className="label">{a.label}</legend>
                <div className="flex w-full gap-1 rounded-sm bg-jh-mist p-1">
                  {a.anchors.map((anchor, n) => {
                    const on = v === n + 1;
                    return (
                      <label key={n} title={`${n + 1} · ${anchor}`} className={`flex h-11 flex-1 cursor-pointer items-center justify-center rounded-xs font-display text-sm font-semibold transition-colors duration-200 ease-out focus-within:ring-2 focus-within:ring-jh-red/15 ${on ? "bg-white text-jh-ink" : "text-jh-mute hover:text-jh-ink"}`}>
                        <input type="radio" name={`${key}:${item}:${a.key}`} value={n + 1} checked={on} onChange={() => set(item, i, n + 1)} className="sr-only" />
                        {n + 1}
                      </label>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-xs text-jh-mute" data-anchor>{typeof v === "number" ? `${v} · ${a.anchors[v - 1]}` : `1 ${a.anchors[0]} … 5 ${a.anchors[4]}`}</p>
              </fieldset>
            );
          })}
        </div>
      </div>
    );
  };

  const openLeft = items.length - done;
  const canSkip = current !== null && !complete(current) && openLeft > 1;
  const canNext = current !== null && complete(current);

  return (
    <form className="space-y-4" aria-labelledby="score-matrix-title" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div>
        <p id="score-matrix-title" className="section-label">{r.title} · 1–5</p>
        <p className="mt-1 text-sm text-jh-mute">{header}</p>
        {assisted && !connections && onConnections && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input ref={file} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void takeConnections(e.target.files?.[0])} />
            <button type="button" onClick={() => file.current?.click()} disabled={disabled} className="btn-secondary btn-sm">Add Connections.csv</button>
            <span className="text-xs text-jh-mute">LinkedIn → Settings → Data privacy → Get a copy of your data → Connections. Stays in your account; your coach sees counts, not names.</span>
          </div>
        )}
        {suggestedLine && <div className="mt-2">{suggestedLine}</div>}
        {fileError && <p role="alert" className="mt-2 text-sm text-jh-red">{fileError}</p>}
      </div>
      {ranked.length > 0 && (
        <ScoredRows kind={kind} rows={ranked} title="Ranked so far" highlight={landed} onOpen={disabled ? undefined : open} />
      )}
      <div className="border-t border-jh-line pt-4">
        {current !== null
          ? card(current)
          : (
            <div className="space-y-1" data-card>
              <p className={`font-semibold leading-snug text-jh-ink ${wide ? "text-xl" : "text-lg"}`}>All {items.length} scored</p>
              <p className="text-sm text-jh-mute">Tap a row above to change it, or send the scores to your coach.</p>
            </div>
          )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {(cursor === null ? deck.length > 0 : cursor > 0) && <button type="button" onClick={back} disabled={disabled} className="text-sm text-jh-mute underline-offset-2 hover:text-jh-ink hover:underline">‹ Back</button>}
          {canSkip && <button type="button" onClick={skip} disabled={disabled} className="text-sm text-jh-mute underline-offset-2 hover:text-jh-ink hover:underline">Skip for now</button>}
        </div>
        {canNext && <button type="button" onClick={() => advance(draft, cursor!)} disabled={disabled} className="btn-secondary h-11">Next ›</button>}
      </div>
      <div className="flex gap-0.5" role="progressbar" aria-label={`${r.items} scored`} aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done}>
        {deck.map((item) => <span key={item} className={`h-1 flex-1 rounded-pill ${complete(item) ? "bg-jh-ink" : item === current ? "bg-jh-line-2" : "bg-jh-line"}`} />)}
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-xs text-jh-mute" role="status">{done} of {items.length} scored</span>
        <button type="submit" disabled={!allDone || disabled} className="btn-primary h-11">Send scores</button>
      </div>
    </form>
  );
}

// The portal's reasons under a company's name: one short line per axis, the axis word in label weight, a number
// where one was suggested, the people and the matched competency in body ink. The source is the row's one link.
function EvidenceBlock({ evidence, suggested, axes }: { evidence: CompanyEvidence; suggested: readonly (number | null)[]; axes: readonly string[] }) {
  const n = (axis: string) => suggested[axes.indexOf(axis)];
  const Line = ({ axis, label, children }: { axis: string; label: string; children: React.ReactNode }) => (
    <p className="text-xs leading-5 text-jh-mute line-clamp-2"><span className="label mb-0 mr-1 inline">{label}{n(axis) !== null && n(axis) !== undefined ? ` ${n(axis)}` : ""} ·</span>{children}</p>
  );
  const growth = evidence.growth.why.map((w, i) => (w.endsWith(" ›") ? <span key={i}>{i ? " · " : ""}{w.slice(0, -2)} <span className="text-jh-body">›</span></span> : <span key={i}>{i ? " · " : ""}{w}</span>));
  const access = evidence.access.contacts.length
    ? <>{evidence.access.contacts.map((c, i) => <span key={c.name}>{i ? " · " : ""}<span className="text-jh-body">{c.name}</span>{c.position ? `, ${c.position}` : ""}</span>)}{evidence.access.more ? ` · +${evidence.access.more} more` : ""}</>
    : <>{evidence.access.suggested === 3 ? "no connection on file — a posting is a route" : "no connection on file"}</>;
  const proof = evidence.proof.phrases.length
    ? <>they post for {evidence.proof.phrases.map((p, i) => <span key={p}>{i ? ", " : ""}&ldquo;{p}&rdquo;</span>)} — {evidence.proof.matches.length ? <>you have <span className="text-jh-body">{evidence.proof.matches.join(", ")}</span></> : "none of your skills in their words"}</>
    : <>{evidence.proof.line}</>;
  return (
    <div className="space-y-1 pt-1" data-evidence>
      <Line axis="growth" label="Signal">{growth}</Line>
      <Line axis="interest" label="Fit">{evidence.interest.line}</Line>
      <Line axis="access" label="Access">{access}</Line>
      <Line axis="proof" label="Skills">{proof}</Line>
    </div>
  );
}

// The scored table — as the member's turn (ranked rows, the numbers in mono, the total in ink; one thin divider marks
// the rubric's cut; no colour — the coach's words carry the judgement) and, with `onOpen`, as the deck's live ranking:
// the same rows, each a button that reopens its card, the one that just landed on `jh-flash`. A changed suggestion
// shows its digit in body ink with what the portal had, mute, beside it.
export function ScoredRows({ kind, rows, title, highlight, onOpen, muted }: {
  kind: RubricKind;
  rows: readonly ScoredRow[];
  /** "Ranked so far" over the live ranking; the default names the scored turn. */
  title?: string;
  /** The row that just landed, and a tick so the same row landing again flashes again. */
  highlight?: { item: string; tick: number } | null;
  /** Rows reopen their card. */
  onOpen?: (item: string) => void;
  /** Rows out of the playoff's seats (docs/UX_COACH_PLAYOFF.md §1): shown mute with *sits out*, still ranked. */
  muted?: readonly string[];
}) {
  const r = rubricOf(kind);
  const ranked = byRank(rows);
  const digits = (s: ScoredRow) => r.axes.map((a, j) => {
    const o = s.overrides?.find((x) => x.axis === a.key);
    return <span key={a.key}>{j ? " · " : ""}{o ? <span className="text-jh-body" title={`was ${o.from}`}>{s.values[j]}<span className="text-jh-mute"> ({o.from})</span></span> : s.values[j]}</span>;
  });
  const changed = rows.filter((s) => s.overrides?.length).length;
  return (
    <div className="space-y-2">
      <p className="section-label">{title ?? `Scored ${rows.length} ${rows.length === 1 ? r.item : r.items}`}</p>
      <ol className="text-sm">
        {ranked.map((s, i) => {
          const lit = highlight?.item === s.item;
          const out = !!muted?.includes(s.item);
          const inner = (
            <>
              <span className="w-5 shrink-0 text-right font-mono text-xs text-jh-mute">{s.rank}</span>
              <span className={`min-w-0 flex-1 truncate ${out ? "text-jh-mute" : "text-jh-ink"}`}>{s.item}</span>
              {out && <span className="shrink-0 text-xs text-jh-mute">sits out</span>}
              <span className="shrink-0 font-mono text-xs text-jh-mute" aria-label={r.axes.map((a, j) => `${a.label} ${s.values[j]}`).join(", ")}>{digits(s)}</span>
              <span className={`w-6 shrink-0 text-right font-mono text-sm font-semibold ${out ? "text-jh-mute" : "text-jh-ink"}`}>{s.total}</span>
            </>
          );
          return (
            <li key={`${s.item}:${lit ? highlight!.tick : 0}`} className={`${i === r.cut ? "border-t border-jh-line-2 pt-1" : ""} ${lit ? "jh-flash -mx-2 rounded-xs px-2" : ""}`} data-landed={lit || undefined} data-out={out || undefined}>
              {onOpen
                ? <button type="button" onClick={() => onOpen(s.item)} aria-label={`Change ${s.item}`} className="flex w-full items-baseline gap-3 rounded-xs py-1.5 text-left hover:bg-jh-mist">{inner}</button>
                : <span className="flex items-baseline gap-3 py-1.5">{inner}</span>}
            </li>
          );
        })}
      </ol>
      {ranked.length > r.cut && <p className="text-xs text-jh-mute">{r.cutLine}</p>}
      {changed > 0 && <p className="text-xs text-jh-mute">{changed} {changed === 1 ? "suggestion" : "suggestions"} changed — the portal&apos;s number in brackets.</p>}
    </div>
  );
}
