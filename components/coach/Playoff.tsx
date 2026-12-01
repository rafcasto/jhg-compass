"use client";

import { useEffect, useRef, useState } from "react";
import { PLAYOFF_QUESTION, answerLine, applyTriage, leadOf, nextPair, pairCount, pickLine, remainingOf, seatsOf, type PlayedNote, type PlayoffNote, type PlayoffPick, type TriageAnswer, type TriageCard } from "@/lib/engine/coach/playoff";
import type { ScoredRow } from "@/lib/engine/coach/rubrics";
import { ScoredRows } from "./ScoreMatrix";

// Triage and the playoff (docs/UX_COACH_PLAYOFF.md): the form the coach's code turn shows after the skills are scored.
// Two live surfaces above the card — the ranking after triage (`ScoredRows`, sit-outs mute) and the six seats — and one
// decision in the slot: a flag's card (one bold line, two answers, at most one line of text), then a pair (the prompt's
// question, two full-width buttons), then the three to confirm. The answers are local until *These are my three* — one
// send, one write; `applyTriage` here is the same code the route runs, so what the member watches is what is stored.
// Nothing slides; a landed decision flashes once in the ranking. ‹ Back undoes the last decision. 1 / 2 pick on a
// two-answer card.

export interface PlayedAnswer { answers: TriageAnswer[]; picks: PlayoffPick[] }

type Draft = { answers: TriageAnswer[]; picks: PlayoffPick[] };
const DRAFTS = new Map<string, Draft>();
const draftKey = (note: PlayoffNote) => `${note.cards.map((c) => c.id).join("|")}::${note.rows.map((r) => r.item).join("|")}`;

const digits = (s: ScoredRow) => s.values.join("·");

export default function Playoff({ note, onSubmit, disabled = false, wide = false }: {
  note: PlayoffNote;
  onSubmit: (played: PlayedAnswer) => void;
  disabled?: boolean;
  wide?: boolean;
}) {
  const key = draftKey(note);
  const [draft, setDraft] = useState<Draft>(() => DRAFTS.get(key) ?? { answers: [], picks: [] });
  useEffect(() => { DRAFTS.set(key, draft); }, [key, draft]);
  const { answers, picks } = draft;
  const [landed, setLanded] = useState<{ item: string; tick: number } | null>(null);

  const { rows, out } = applyTriage(note.rows, note.cards, answers);
  const seats = seatsOf(rows, out);
  const card: TriageCard | null = note.cards.find((c) => !answers.some((a) => a.id === c.id)) ?? null;
  const pair = card ? null : nextPair(seats, picks);
  const lead = card || pair ? null : leadOf(seats, picks);
  const pairs = pairCount(seats);

  const answer = (a: TriageAnswer) => {
    const c = note.cards.find((x) => x.id === a.id);
    setDraft((d) => ({ ...d, answers: [...d.answers.filter((x) => x.id !== a.id), a] }));
    if (c?.items[0]) setLanded((l) => ({ item: c.items[0], tick: (l?.tick ?? 0) + 1 }));
  };
  const pick = (p: PlayoffPick) => { setDraft((d) => ({ ...d, picks: [...d.picks, p] })); setLanded((l) => ({ item: p.winner, tick: (l?.tick ?? 0) + 1 })); };
  const back = () => setDraft((d) => (d.picks.length ? { ...d, picks: d.picks.slice(0, -1) } : { ...d, answers: d.answers.slice(0, -1) }));
  const canBack = answers.length > 0 || picks.length > 0;
  const submit = () => { if (!lead || disabled) return; DRAFTS.delete(key); onSubmit({ answers, picks }); };

  // The seat's state in words — never only in weight.
  const losers = new Set(picks.map((p) => p.pair.find((x) => x !== p.winner)!));
  const winners = new Set(picks.map((p) => p.winner));
  const now = new Set(pair ? [pair[0].item, pair[1].item] : []);
  const stateOf = (item: string): "through" | "out" | "up now" | "" => (losers.has(item) ? "out" : winners.has(item) || (lead && remainingOf(seats, picks).some((s) => s.item === item)) ? "through" : now.has(item) ? "up now" : "");

  const heading = wide ? "text-lg" : "text-base";
  const position = card ? `Flag ${note.cards.indexOf(card) + 1} of ${note.cards.length}` : pair ? `Pair ${picks.length + 1} of ${pairs}` : null;

  return (
    <form className="space-y-4" aria-labelledby="playoff-title" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div>
        <p id="playoff-title" className="section-label">The playoff · {seats.length} seats, 3 go through</p>
        <p className="mt-1 text-sm text-jh-mute">{note.cards.length ? "The portal's flags first — one decision each — then the pairs." : "No flags: the scores separate and the top six are proven. Straight to the pairs."}</p>
      </div>
      <ScoredRows kind="skills" rows={rows} title="Ranked" highlight={landed} muted={out} />
      <div className="space-y-2">
        <p className="section-label">The seats</p>
        <ol className="text-sm" data-seats>
          {seats.map((s, i) => {
            const st = stateOf(s.item);
            return (
              <li key={s.item} className="flex items-baseline gap-3 py-1" data-state={st || undefined}>
                <span className="w-5 shrink-0 text-right font-mono text-xs text-jh-mute">{i + 1}</span>
                <span className={`min-w-0 flex-1 truncate ${st === "out" ? "text-jh-mute" : st === "through" ? "font-semibold text-jh-ink" : "text-jh-ink"}`}>{s.item}</span>
                {st && <span className={`shrink-0 text-xs ${st === "through" ? "text-jh-ink" : "text-jh-mute"}`}>{st}</span>}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="border-t border-jh-line pt-4" data-card>
        {card ? <TriageSlot key={card.id} card={card} rows={rows} heading={heading} disabled={disabled} onAnswer={answer} />
          : pair ? <PairSlot key={`${pair[0].item}|${pair[1].item}`} pair={pair} seats={seats} heading={heading} disabled={disabled} onPick={pick} />
          : lead ? (
            <div className="space-y-1">
              <p className={`font-semibold leading-snug text-jh-ink ${heading}`}>Your three — {lead.join(" · ")}.</p>
              <p className="text-sm text-jh-mute">Spelled as scored; your coach turns them into competencies next.</p>
            </div>
          ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-4">
          {canBack && <button type="button" onClick={back} disabled={disabled} className="text-sm text-jh-mute underline-offset-2 hover:text-jh-ink hover:underline">‹ Back</button>}
          {position && <span className="font-mono text-xs text-jh-mute" role="status">{position}</span>}
        </div>
        {lead && <button type="submit" disabled={disabled} className="btn-primary h-11">These are my three</button>}
      </div>
    </form>
  );
}

// A flag's card: one bold line, the answers as full-width secondary buttons; an answer that asks for a line opens one field
// under it; the whole-set card is checkbox rows over the ranked skills. Keys 1 / 2 pick on a two-answer card.
function TriageSlot({ card, rows, heading, disabled, onAnswer }: { card: TriageCard; rows: readonly ScoredRow[]; heading: string; disabled: boolean; onAnswer: (a: TriageAnswer) => void }) {
  const [choosing, setChoosing] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => { if (choosing) field.current?.focus(); }, [choosing]);
  useEffect(() => {
    if (card.pick || card.options.length !== 2) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (disabled || choosing || (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const i = e.key === "1" ? 0 : e.key === "2" ? 1 : -1;
      if (i < 0) return;
      e.preventDefault();
      choose(card.options[i].value);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.id, choosing, disabled]);
  const choose = (value: string) => {
    const o = card.options.find((x) => x.value === value);
    if (!o) return;
    if (o.text) { setChoosing(value); return; }
    onAnswer({ id: card.id, choice: value });
  };
  const sendText = () => { const t = text.trim(); if (!choosing || !t) return; onAnswer({ id: card.id, choice: choosing, text: t.slice(0, 200) }); };
  const toggle = (item: string) => setPicked((p) => (p.includes(item) ? p.filter((x) => x !== item) : p.length < (card.pick ?? 0) ? [...p, item] : p));
  const option = choosing ? card.options.find((o) => o.value === choosing) : null;

  return (
    <div className="space-y-3" aria-labelledby={`card-${card.id}`}>
      <p id={`card-${card.id}`} className={`font-semibold leading-snug text-jh-ink ${heading}`}>{card.line}</p>
      {card.pick ? (
        <>
          <div className="space-y-1" role="group" aria-label="Which sit out">
            {rows.map((s) => {
              const on = picked.includes(s.item);
              return (
                <label key={s.item} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xs px-2 text-sm hover:bg-jh-mist ${on ? "text-jh-ink" : "text-jh-body"}`}>
                  <input type="checkbox" checked={on} disabled={disabled || (!on && picked.length >= (card.pick ?? 0))} onChange={() => toggle(s.item)} className="h-4 w-4 accent-jh-ink" />
                  <span className="min-w-0 flex-1 truncate">{s.item}</span>
                  <span className="font-mono text-xs text-jh-mute">{digits(s)} · {s.total}</span>
                </label>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-xs text-jh-mute">{picked.length} of {card.pick}</span>
            <button type="button" disabled={disabled || picked.length !== card.pick} onClick={() => onAnswer({ id: card.id, choice: card.options[0].value, items: picked })} className="btn-secondary h-11">{card.options[0].label}</button>
          </div>
        </>
      ) : option ? (
        <div className="space-y-2">
          <label className="label" htmlFor={`card-${card.id}-text`}>{option.text!.label}</label>
          <input ref={field} id={`card-${card.id}-text`} className="field h-11 py-0" value={text} maxLength={200} placeholder={option.text!.placeholder} disabled={disabled} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); sendText(); } }} />
          <div className="flex items-center justify-between gap-3">
            <button type="button" onClick={() => { setChoosing(null); setText(""); }} disabled={disabled} className="text-sm text-jh-mute underline-offset-2 hover:text-jh-ink hover:underline">‹ Other answer</button>
            <button type="button" onClick={sendText} disabled={disabled || !text.trim()} className="btn-secondary h-11">Continue</button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {card.options.map((o, i) => (
            <button key={o.value} type="button" onClick={() => choose(o.value)} disabled={disabled} className="btn-secondary flex min-h-11 w-full items-center gap-3 text-left">
              <span className="font-mono text-xs opacity-70">{i + 1}</span>
              <span className="min-w-0 flex-1">{o.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// A pair: the prompt's question, two full-width buttons — seed, name, digits, total. The tap is the answer; 1 / 2 pick.
function PairSlot({ pair, seats, heading, disabled, onPick }: { pair: readonly [ScoredRow, ScoredRow]; seats: readonly ScoredRow[]; heading: string; disabled: boolean; onPick: (p: PlayoffPick) => void }) {
  const choose = (winner: string) => onPick({ pair: [pair[0].item, pair[1].item], winner });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (disabled || (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === "1") { e.preventDefault(); choose(pair[0].item); }
      if (e.key === "2") { e.preventDefault(); choose(pair[1].item); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pair[0].item, pair[1].item, disabled]);
  const seed = (s: ScoredRow) => seats.findIndex((x) => x.item === s.item) + 1;
  return (
    <div className="space-y-3">
      <p className={`font-semibold leading-snug text-jh-ink ${heading}`}>{PLAYOFF_QUESTION}</p>
      <div className="space-y-2">
        {[pair[0], pair[1]].map((s) => (
          <button key={s.item} type="button" onClick={() => choose(s.item)} disabled={disabled} aria-label={`${s.item} — ${s.values.join(" · ")}, ${s.total}`} className="btn-secondary flex min-h-11 w-full items-center gap-3 text-left">
            <span className="w-4 shrink-0 font-mono text-xs opacity-70">{seed(s)}</span>
            <span className="min-w-0 flex-1 leading-snug">{s.item}</span>
            <span className="shrink-0 font-mono text-xs opacity-70">{digits(s)}</span>
            <span className="w-6 shrink-0 text-right font-mono text-sm font-semibold">{s.total}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// The record as the member's turn (docs/UX_COACH_PLAYOFF.md §3): one line a decision, one a pair, then the three. No colour.
export function PlayedRows({ note, played, onAgain }: { note?: PlayoffNote | null; played: PlayedNote; /** On the latest record while nothing waits: the triage and the playoff again, over the skills as stored (§7). */ onAgain?: () => void }) {
  const lines = note ? note.cards.map((c) => { const a = played.answers.find((x) => x.id === c.id); return a ? answerLine(c, a) : null; }).filter((x): x is string => !!x) : [];
  return (
    <div className="space-y-2 text-sm">
      <p className="section-label">Triage and playoff</p>
      {lines.length > 0 && <ul className="space-y-1 text-jh-ink">{lines.map((l) => <li key={l}>{l}</li>)}</ul>}
      {played.picks.length > 0 && <ul className="space-y-1 text-jh-ink">{played.picks.map((p) => <li key={p.winner}>{pickLine(p)}</li>)}</ul>}
      <p className="text-jh-ink"><span className="label mb-0 mr-1 inline">Lead skills ·</span>{played.lead.join(" · ")}</p>
      {onAgain && <button type="button" onClick={onAgain} className="text-sm text-jh-mute underline-offset-2 hover:text-jh-ink hover:underline">Run the playoff again ›</button>}
    </div>
  );
}
