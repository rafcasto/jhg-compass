"use client";

import { useEffect, useRef, useState } from "react";
import { asRecord, type FieldValue, type StepField } from "@/lib/engine/coach/script";

// The sorting deck — a `bucket` field as the scoring deck sorts skills (docs/UX_COACH_SCORE_DECK.md; docs/UX_SCRIPTED_COACH.md
// §3 `bucket`): one row a card, one radio group of the field's options (three 44 px segments on a mist track), the tap sorts the row
// into *Sorted so far* and the next card takes the slot; ‹ Back, Skip for now, a sorted row reopens its card. The value contract is
// the field's — `{ row: option }` — so the step's validate, patch and summary do not know the form changed. Twelve rows as twelve
// `Segmented` lines overflowed the slot with nothing to scroll (defect fixed 2026-12-01); the deck is one card tall whatever the count.

export default function BucketDeck({ field: f, value, onChange, disabled = false, describedBy, children }: {
  field: StepField;
  value: FieldValue | undefined;
  onChange: (v: FieldValue) => void;
  disabled?: boolean;
  describedBy?: string;
  /** The field's help or problem line, under the deck. */
  children?: React.ReactNode;
}) {
  const rows = f.rows ?? [];
  const options = f.options ?? [];
  const r = asRecord(value);
  const sorted = (row: string) => !!r[row];

  // The deck: the rows in the order they are asked (Skip for now sends one to the back); the cursor is the card in the slot,
  // null once every row is sorted.
  const [deck, setDeck] = useState<string[]>(() => [...rows]);
  useEffect(() => { setDeck((d) => (d.length === rows.length && d.every((x) => rows.includes(x)) ? d : [...rows])); }, [rows.join("\u0000")]); // eslint-disable-line react-hooks/exhaustive-deps
  const firstOpen = (order: readonly string[], rec: Record<string, string>, after = -1): number | null => {
    for (let i = after + 1; i < order.length; i++) if (!rec[order[i]]) return i;
    for (let i = 0; i <= after && i < order.length; i++) if (!rec[order[i]]) return i;
    return null;
  };
  const [cursor, setCursor] = useState<number | null>(() => firstOpen(rows, r) ?? (rows.length ? 0 : null));
  const current = cursor === null ? null : deck[cursor] ?? null;
  const [landed, setLanded] = useState<{ item: string; tick: number } | null>(null);
  const group = useRef<HTMLFieldSetElement | null>(null);
  const advanced = useRef(false);
  useEffect(() => { if (advanced.current) { advanced.current = false; (group.current?.querySelector<HTMLInputElement>("input:checked") ?? group.current?.querySelector<HTMLInputElement>("input"))?.focus(); } }, [cursor]);

  const choose = (row: string, k: string) => {
    const was = sorted(row);
    const next = { ...r, [row]: k };
    onChange(next);
    setLanded((l) => ({ item: row, tick: (l?.tick ?? 0) + 1 }));
    // The tap sorts an open card and the next takes the slot; a reopened card re-sorts in place and stays.
    if (!was && cursor !== null) { advanced.current = true; setCursor(firstOpen(deck, next, cursor)); }
  };
  const skip = () => {
    if (cursor === null) return;
    const nextDeck = [...deck.filter((_, i) => i !== cursor), deck[cursor]];
    setDeck(nextDeck);
    advanced.current = true;
    setCursor(firstOpen(nextDeck, r, cursor - 1));
  };
  const back = () => { if (cursor === null) setCursor(deck.length - 1); else if (cursor > 0) setCursor(cursor - 1); };
  const open = (row: string) => setCursor(deck.indexOf(row));

  const done = rows.filter(sorted).length;
  const openLeft = rows.length - done;
  const canSkip = current !== null && !sorted(current) && openLeft > 1;
  const canNext = current !== null && sorted(current);
  const optionOf = (k: string) => options.find((o) => o.value === k);
  const id = `bucket-${f.key}`;

  return (
    <div className="space-y-4" aria-describedby={describedBy}>
      <div>
        <p className="section-label">{f.label}</p>
        <p className="mt-1 text-sm text-jh-mute">One at a time. Tap {options.map((o) => o.label).join(", ").replace(/, ([^,]*)$/, " or $1")} — the tap sorts it and the next takes the slot. Type 1–{options.length} to go faster.</p>
      </div>
      {done > 0 && (
        <div className="space-y-3" data-sorted>
          {options.map((o) => {
            const inBucket = rows.filter((row) => r[row] === o.value);
            if (!inBucket.length) return null;
            return (
              <div key={o.value} className="space-y-1">
                <p className="section-label">{o.label} · {inBucket.length}</p>
                <ul className="text-sm">
                  {inBucket.map((row) => {
                    const lit = landed?.item === row;
                    return (
                      <li key={`${row}:${lit ? landed!.tick : 0}`} className={lit ? "jh-flash -mx-2 rounded-xs px-2" : ""} data-landed={lit || undefined}>
                        <button type="button" onClick={() => open(row)} disabled={disabled} aria-label={`Change ${row}`} className="flex w-full items-baseline gap-3 rounded-xs py-1.5 text-left hover:bg-jh-mist">
                          <span className="min-w-0 flex-1 truncate text-jh-ink">{row}</span>
                          {f.rowHints?.[row] && <span className="shrink-0 text-xs text-jh-mute">{f.rowHints[row]}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
      <div className="border-t border-jh-line pt-4">
        {current !== null ? (
          <div className="space-y-4" data-card>
            <div className="space-y-1">
              <p className="font-semibold leading-snug text-lg text-jh-ink">{current}</p>
              {f.rowHints?.[current] && <p className="text-xs text-jh-mute">{f.rowHints[current]}</p>}
            </div>
            <fieldset ref={group} disabled={disabled} aria-label={`${current}: ${f.label}`} className="min-w-0 disabled:opacity-60"
              onKeyDown={(e) => { const n = Number(e.key); if (Number.isInteger(n) && n >= 1 && n <= options.length) { e.preventDefault(); choose(current, options[n - 1].value); } }}>
              <div className="flex w-full gap-1 rounded-sm bg-jh-mist p-1">
                {options.map((o, n) => {
                  const on = r[current] === o.value;
                  return (
                    <label key={o.value} title={o.hint ? `${o.label} · ${o.hint}` : o.label} className={`flex h-11 flex-1 cursor-pointer items-center justify-center rounded-xs font-display text-sm font-semibold transition-colors duration-200 ease-out focus-within:ring-2 focus-within:ring-jh-red/15 ${on ? "bg-white text-jh-ink" : "text-jh-mute hover:text-jh-ink"}`}>
                      <input type="radio" name={`${id}:${current}`} value={o.value} checked={on} onChange={() => choose(current, o.value)} className="sr-only" aria-label={o.label} />
                      <span aria-hidden>{n + 1} · {o.label}</span>
                    </label>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-jh-mute" data-anchor>{r[current] ? `${optionOf(r[current])?.label ?? r[current]}${optionOf(r[current])?.hint ? ` · ${optionOf(r[current])!.hint}` : ""}` : options.filter((o) => o.hint).map((o) => `${o.label}: ${o.hint}`).join(" · ") || " "}</p>
            </fieldset>
          </div>
        ) : (
          <div className="space-y-1" data-card>
            <p className="font-semibold leading-snug text-lg text-jh-ink">All {rows.length} sorted</p>
            <p className="text-sm text-jh-mute">Tap a row above to change it, or continue.</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {(cursor === null ? deck.length > 0 : cursor > 0) && <button type="button" onClick={back} disabled={disabled} className="text-sm text-jh-mute underline-offset-2 hover:text-jh-ink hover:underline">‹ Back</button>}
          {canSkip && <button type="button" onClick={skip} disabled={disabled} className="text-sm text-jh-mute underline-offset-2 hover:text-jh-ink hover:underline">Skip for now</button>}
        </div>
        {canNext && <button type="button" onClick={() => { advanced.current = true; setCursor(firstOpen(deck, r, cursor!)); }} disabled={disabled} className="btn-secondary h-11">Next ›</button>}
      </div>
      <div className="flex gap-0.5" role="progressbar" aria-label={`${f.label} sorted`} aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={done}>
        {deck.map((row) => <span key={row} className={`h-1 flex-1 rounded-pill ${sorted(row) ? "bg-jh-ink" : row === current ? "bg-jh-line-2" : "bg-jh-line"}`} />)}
      </div>
      <p className="font-mono text-xs text-jh-mute" role="status">{done} of {rows.length} sorted</p>
      {children}
    </div>
  );
}
