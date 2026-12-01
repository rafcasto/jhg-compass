"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ProfileFile } from "@/lib/careerops/profile-file";
import { trueNorthText, type Goal } from "@/lib/goal";
import { asRows, type FieldValue, type JobLike, type StepField } from "@/lib/engine/coach/script";
import { CLUSTER_CAPS, coverageOf, countOf, levelsOf, levelOf, northStarRole, pruneEmpty, rowComplete, shapeClusters, topKeepersFor, type ClusterRow } from "@/lib/engine/coach/script/clusters";
import { ENGINE_JOB_LABELS, type EngineJobType } from "@/lib/engine/keys";
import JobStatus from "./JobStatus";

// The cluster deck (docs/UX_COACH_CLUSTER_DECK.md): Part B's clusters as three decks over one `clusters[]` value —
//   A · Place the titles: one title a card, a segment per cluster + New ›; the tap places it in Your role map.
//   B · Name the clusters: one cluster a card — name · keepers (toggles over the member's own) · buys · level (segments).
//   C · The primary: the clusters as radios, the North Star sentence filling in on the tap.
// The draft job seeds every card (agree or change — Next › keeps a card as it is); without it the decks start empty. The
// member's Continue is StepSlot's; this component only shapes the value. Nothing moves; the landed row flashes.

type View = { deck: "A"; i: number } | { deck: "B"; i: number } | { deck: "C" };
const lower = (s: string) => s.trim().toLowerCase();
const DRAFT_WAIT_MS = 20_000;

export default function ClusterDeck({ field: f, value, onChange, profile, draft, onStartDraft, uid, jobHref, reopened = false, disabled = false, wide = false, children }: {
  field: StepField;
  value: FieldValue | undefined;
  onChange: (v: FieldValue) => void;
  profile: ProfileFile;
  /** The latest clusters job — its result seeds the deck while it is empty; running, the slot shows its line. */
  draft?: JobLike | null;
  onStartDraft?: () => void;
  uid?: string;
  jobHref?: string;
  /** Back · Change ›: the stored clusters are the value — open on deck C (the cheapest change), Back into B and A. */
  reopened?: boolean;
  disabled?: boolean;
  wide?: boolean;
  /** The step's help or problem line, under the deck. */
  children?: ReactNode;
}) {
  const postingsIn = profile.jhg?.trueNorth?.postings;
  const postings = useMemo(() => postingsIn ?? [], [postingsIn]);
  const keepers = useMemo(() => (f.options ?? []).map((o) => o.value), [f.options]);
  const rowsIn = f.rows;
  const dealt = useMemo(() => rowsIn ?? [], [rowsIn]);
  const rows = useMemo(() => asRows(value), [value]);
  const set = (next: ClusterRow[]) => onChange(pruneEmpty(next) as unknown as FieldValue);

  // The draft: started once as the deck opens with nothing stored; its clusters seed the value once; the member may go without it.
  const [noDraft, setNoDraft] = useState(false);
  const [waitedLong, setWaitedLong] = useState(false);
  const started = useRef(false);
  const seeded = useRef(false);
  const draftRunning = !!draft && (draft.status === "queued" || draft.status === "running");
  const draftRows = useMemo(() => (draft?.status === "done" ? shapeClusters((draft.result as { clusters?: unknown } | null)?.clusters, dealt, keepers, postings) : []), [draft, dealt, keepers, postings]);
  useEffect(() => {
    if (rows.length || noDraft || started.current || !onStartDraft || draft) return;
    started.current = true; onStartDraft();
  }, [rows.length, noDraft, onStartDraft, draft]);
  useEffect(() => {
    if (rows.length || seeded.current || !draftRows.length) return;
    seeded.current = true; set(draftRows);
  }, [draftRows, rows.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!draftRunning) { setWaitedLong(false); return; }
    const t = setTimeout(() => setWaitedLong(true), DRAFT_WAIT_MS);
    return () => clearTimeout(t);
  }, [draftRunning]);

  // Where a title sits, which titles are open, which clusters are finished.
  const clusterOf = (title: string) => rows.findIndex((r) => r.titles.some((t) => lower(t) === lower(title)));
  const openTitles = dealt.filter((t) => clusterOf(t) < 0);
  const placedCount = dealt.length - openTitles.length;
  const completeCount = rows.filter(rowComplete).length;
  const primaries = rows.filter((r) => r.fit === "primary").length;

  // The deck order for A (Skip for now sends a title to the back) and the view — the first open thing, or deck C when all is set.
  const [order, setOrder] = useState<string[]>(() => [...dealt]);
  useEffect(() => { setOrder((o) => (o.length === dealt.length && o.every((x) => dealt.includes(x)) ? o : [...dealt])); }, [dealt.join("\u0000")]); // eslint-disable-line react-hooks/exhaustive-deps
  const firstView = (): View => {
    if (!reopened && order.length) return { deck: "A", i: 0 }; // a fresh deck is walked card by card — agree or change
    const openIdx = order.findIndex((t) => clusterOf(t) < 0);
    if (openIdx >= 0) return { deck: "A", i: openIdx };
    const inc = rows.findIndex((r) => !rowComplete(r));
    if (inc >= 0) return { deck: "B", i: inc };
    return { deck: "C" };
  };
  const [view, setView] = useState<View | null>(null);
  const draftFailed = !!draft && draft.status === "failed";
  const draftEmpty = !!draft && draft.status === "done" && !draftRows.length;
  const ready = rows.length > 0 || noDraft;
  useEffect(() => { if (ready && view === null) setView(firstView()); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const [landed, setLanded] = useState<{ item: string; tick: number } | null>(null);
  const flash = (item: string) => setLanded((l) => ({ item, tick: (l?.tick ?? 0) + 1 }));

  // ---- deck A ----
  const [naming, setNaming] = useState<string>("");
  const [namingOpen, setNamingOpen] = useState(false);
  // The deck is walked card by card (agree or change): the next card, then any title still open, then deck B from its first cluster.
  const nextOpenAfter = (i: number, r: ClusterRow[] = rows): View => {
    if (i + 1 < order.length) return { deck: "A", i: i + 1 };
    const placedIn = (t: string) => r.some((c) => c.titles.some((x) => lower(x) === lower(t)));
    for (let k = 0; k < order.length; k++) if (!placedIn(order[k])) return { deck: "A", i: k };
    return r.length ? { deck: "B", i: 0 } : { deck: "C" };
  };
  const place = (title: string, into: number, i: number) => {
    const was = clusterOf(title);
    const next = rows.map((r, k) => ({ ...r, titles: k === into ? (r.titles.some((t) => lower(t) === lower(title)) ? r.titles : [...r.titles, title]) : r.titles.filter((t) => lower(t) !== lower(title)) }));
    const pruned = pruneEmpty(next);
    set(pruned);
    flash(title);
    if (was < 0) setView(nextOpenAfter(i, pruned));
  };
  const addCluster = (title: string, name: string, i: number) => {
    const was = clusterOf(title);
    const next = pruneEmpty([...rows.map((r) => ({ ...r, titles: r.titles.filter((t) => lower(t) !== lower(title)) })), { name: name.trim().slice(0, CLUSTER_CAPS.name), titles: [title], axes: [], buys: "", level: levelOf(title), fit: "" }]);
    set(next); flash(title); setNaming(""); setNamingOpen(false);
    if (was < 0) setView(nextOpenAfter(i, next));
  };
  const skipA = (i: number) => {
    const nextOrder = [...order.filter((_, k) => k !== i), order[i]];
    setOrder(nextOrder);
    const placedIn = (t: string) => clusterOf(t) >= 0;
    for (let k = i; k < nextOrder.length; k++) if (!placedIn(nextOrder[k])) return setView({ deck: "A", i: k });
    setView({ deck: "A", i: Math.min(i, nextOrder.length - 1) });
  };

  // ---- deck B ----
  const update = (i: number, patch: Partial<ClusterRow>) => set(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  // Every cluster card is reviewed — Next walks them in order; the deck's own Continue is locked until each is complete.
  const nextIncompleteAfter = (i: number): View => (i + 1 < rows.length ? { deck: "B", i: i + 1 } : rows.findIndex((r) => !rowComplete(r)) >= 0 ? { deck: "B", i: rows.findIndex((r) => !rowComplete(r)) } : { deck: "C" });
  const [otherLevel, setOtherLevel] = useState<Record<number, boolean>>({});

  // ---- deck C ----
  const pickPrimary = (i: number) => { set(rows.map((r, k) => ({ ...r, fit: k === i ? "primary" : r.fit === "primary" || !r.fit ? "secondary" : r.fit }))); flash(rows[i].name); };
  const primary = rows.find((r) => r.fit === "primary");
  const goalNow: Goal = { ...(profile.goal ?? {}), role: primary ? primary.titles[0] ?? "" : "", seniority: primary?.level ?? "" };

  const back = () => {
    if (!view) return;
    if (view.deck === "A") { if (view.i > 0) setView({ deck: "A", i: view.i - 1 }); return; }
    if (view.deck === "B") { if (view.i > 0) setView({ deck: "B", i: view.i - 1 }); else if (order.length) setView({ deck: "A", i: order.length - 1 }); return; }
    if (rows.length) setView({ deck: "B", i: rows.length - 1 }); else if (order.length) setView({ deck: "A", i: order.length - 1 });
  };
  const hero = `font-semibold leading-snug text-jh-ink ${wide ? "text-xl" : "text-lg"}`;
  const link = "text-sm text-jh-mute underline-offset-2 hover:text-jh-ink hover:underline";
  const segment = (on: boolean) => `flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-xs px-2 text-center font-display text-sm font-semibold transition-colors duration-200 ease-out focus-within:ring-2 focus-within:ring-jh-red/15 ${on ? "bg-white text-jh-ink" : "text-jh-mute hover:text-jh-ink"}`;

  // ---- the role map: the live grouping above the slot ----
  const roleMap = rows.length > 0 && (
    <div className="space-y-3" data-role-map>
      <p className="section-label">Your role map</p>
      {rows.map((r, k) => (
        <div key={`${k}:${r.name}`} className="space-y-1">
          <p className="flex items-baseline gap-3 text-sm">
            {rowComplete(r) && <span className="shrink-0 text-xs text-jh-mute" aria-label="complete">✓</span>}
            <button type="button" onClick={() => setView({ deck: "B", i: k })} disabled={disabled} className="min-w-0 flex-1 truncate rounded-xs text-left text-jh-ink hover:bg-jh-mist" aria-label={`Change cluster ${r.name || `Cluster ${k + 1}`}`}>{r.name || <span className="text-jh-mute">Cluster {k + 1} — unnamed</span>}{r.fit === "primary" && <span className="ml-2 text-xs text-jh-mute">primary</span>}</button>
            <span className="shrink-0 font-mono text-xs text-jh-mute">{coverageOf(r.titles, postings)} of {postings.length} postings</span>
          </p>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 pl-3 text-sm">
            {r.titles.map((t) => {
              const lit = landed?.item === t;
              return (
                <li key={`${t}:${lit ? landed!.tick : 0}`} className={lit ? "jh-flash -mx-1 rounded-xs px-1" : ""} data-landed={lit || undefined}>
                  <button type="button" onClick={() => setView({ deck: "A", i: Math.max(0, order.indexOf(t)) })} disabled={disabled} aria-label={`Change ${t}`} className="text-jh-ink underline-offset-2 hover:underline">{t}</button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );

  // ---- the wait ----
  if (view === null) {
    const failed = draftFailed || draftEmpty;
    return (
      <div className="space-y-4">
        {draftRunning && uid && draft && <JobStatus uid={uid} job={{ id: draft.id, type: draft.type, label: ENGINE_JOB_LABELS[draft.type as EngineJobType] ?? draft.type }} href={jobHref} />}
        {!draftRunning && !failed && <p className="text-sm text-jh-mute" role="status">Grouping your titles…</p>}
        {draftFailed && <p className="text-sm text-jh-mute" role="status">The grouping did not come back — {draft?.error ?? "no reason recorded"}.</p>}
        {draftEmpty && <p className="text-sm text-jh-mute" role="status">No grouping came back — place the titles by hand, or try again.</p>}
        {(waitedLong || failed || !onStartDraft) && (
          <div className="flex flex-wrap items-center gap-3">
            {failed && onStartDraft && <button type="button" onClick={() => { started.current = true; onStartDraft(); }} disabled={disabled} className="btn-secondary h-11">Try again</button>}
            <button type="button" onClick={() => setNoDraft(true)} disabled={disabled} className={link}>Start without a draft</button>
          </div>
        )}
        {children}
      </div>
    );
  }

  // ---- deck A ----
  if (view.deck === "A") {
    const title = order[view.i];
    const placedIn = clusterOf(title);
    const evidence = topKeepersFor(title, postings, keepers);
    const count = countOf(title, postings);
    const suggestion = draftRows.find((r) => r.titles.some((t) => lower(t) === lower(title)))?.name;
    const openLeft = openTitles.length;
    return (
      <div className="space-y-4">
        <p className="text-sm text-jh-mute">One title at a time. Pick the problem it is hired to solve — or New › for one not listed. Type a digit to go faster.</p>
        {roleMap}
        <div className="border-t border-jh-line pt-4 space-y-4" data-card data-deck="A">
          <div className="space-y-1">
            <div className="flex items-baseline justify-between gap-3">
              <p className={`min-w-0 ${hero}`}>{title}</p>
              {count > 0 && <span className="shrink-0 font-mono text-xs text-jh-mute">in {count} posting{count === 1 ? "" : "s"}</span>}
            </div>
            {evidence.length > 0 && <p className="text-xs text-jh-mute" data-evidence>{evidence.join(" · ")}</p>}
          </div>
          {/* A cluster's name is a sentence — three in one segmented row truncate to nothing (seen 2026-12-01); the choice is rows, deck C's grammar. */}
          <fieldset disabled={disabled} aria-label={`${title}: cluster`} className="min-w-0 disabled:opacity-60"
            onKeyDown={(e) => { const n = Number(e.key); if (Number.isInteger(n) && n >= 1 && n <= rows.length) { e.preventDefault(); place(title, n - 1, view.i); } }}>
            <ul className="divide-y divide-jh-line border-y border-jh-line">
              {rows.map((r, k) => {
                const on = placedIn === k;
                return (
                  <li key={`${k}:${r.name}`}>
                    <label className={`flex min-h-11 cursor-pointer items-baseline gap-3 py-3 ${on ? "-mx-2 rounded-xs bg-jh-mist px-2" : ""}`}>
                      <input type="radio" name={`cluster-${title}`} value={String(k)} checked={on} onChange={() => place(title, k, view.i)} className="h-4 w-4 shrink-0 translate-y-0.5 accent-jh-ink" aria-label={r.name || `Cluster ${k + 1}`} />
                      <span className="w-4 shrink-0 font-mono text-xs text-jh-mute" aria-hidden>{k + 1}</span>
                      <span className="min-w-0 flex-1 text-[15px] text-jh-ink">{r.name || <span className="text-jh-mute">Cluster {k + 1} — unnamed</span>}</span>
                      <span className="shrink-0 font-mono text-xs text-jh-mute">{coverageOf(r.titles, postings)} of {postings.length}</span>
                    </label>
                  </li>
                );
              })}
              {rows.length < CLUSTER_CAPS.clusters && (
                <li>
                  <button type="button" onClick={() => setNamingOpen(true)} aria-expanded={namingOpen} aria-label="New ›" className="flex min-h-11 w-full items-baseline gap-3 py-3 text-left">
                    <span className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="w-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1 text-[15px] text-jh-ink">New ›</span>
                    <span className="shrink-0 text-xs text-jh-mute">a problem not listed</span>
                  </button>
                </li>
              )}
            </ul>
            <p className="mt-1.5 text-xs text-jh-mute" data-anchor>{placedIn >= 0 ? `${rows[placedIn].name || `Cluster ${placedIn + 1}`} · ${coverageOf(rows[placedIn].titles, postings)} of ${postings.length} postings` : suggestion ? `Suggested: ${suggestion}` : "No suggestion yet — pick a row, or New ›"}</p>
          </fieldset>
          {namingOpen && (
            <div className="space-y-2" data-new-cluster>
              <label htmlFor={`new-cluster-${view.i}`} className="label">What is the employer hiring to solve?</label>
              <div className="flex gap-2">
                <input id={`new-cluster-${view.i}`} type="text" value={naming} onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (naming.trim()) addCluster(title, naming, view.i); } }} placeholder="Ship on time" maxLength={CLUSTER_CAPS.name} disabled={disabled} className="field h-11 min-w-0 flex-1 py-0" />
                <button type="button" onClick={() => addCluster(title, naming, view.i)} disabled={disabled || !naming.trim()} className="btn-secondary h-11">Add</button>
              </div>
              {rows.length >= CLUSTER_CAPS.recommended && <p className="text-xs text-jh-mute">Staying open to everything reads as clear about nothing — two or three clusters is the aim.</p>}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {view.i > 0 && <button type="button" onClick={back} disabled={disabled} className={link}>‹ Back</button>}
            {placedIn < 0 && openLeft > 1 && <button type="button" onClick={() => skipA(view.i)} disabled={disabled} className={link}>Skip for now</button>}
          </div>
          {placedIn >= 0 && <button type="button" onClick={() => setView(nextOpenAfter(view.i))} disabled={disabled} className="btn-secondary h-11">Next ›</button>}
        </div>
        <div className="flex gap-0.5" role="progressbar" aria-label="Titles placed" aria-valuemin={0} aria-valuemax={dealt.length} aria-valuenow={placedCount}>
          {order.map((t) => <span key={t} className={`h-1 flex-1 rounded-pill ${clusterOf(t) >= 0 ? "bg-jh-ink" : t === title ? "bg-jh-line-2" : "bg-jh-line"}`} />)}
        </div>
        <p className="font-mono text-xs text-jh-mute" role="status">{placedCount} of {dealt.length} placed</p>
        {children}
      </div>
    );
  }

  // ---- deck B ----
  if (view.deck === "B") {
    const i = Math.min(view.i, rows.length - 1);
    const r = rows[i];
    if (!r) { setView({ deck: "C" }); return null; }
    const levels = levelsOf(r.titles);
    const levelOptions = [...levels, ...(r.level && !levels.includes(r.level) ? [r.level] : [])];
    const other = otherLevel[i] || (!!r.level && !levels.includes(r.level));
    const id = `cluster-${i}`;
    return (
      <div className="space-y-4">
        <p className="text-sm text-jh-mute">Name each group by the problem it solves, tick the keepers that belong, say what the employer buys, and the level the postings name.</p>
        {roleMap}
        <div className="border-t border-jh-line pt-4 space-y-4" data-card data-deck="B">
          <div className="space-y-1">
            <div className="flex items-baseline justify-between gap-3">
              <p className={`min-w-0 ${hero}`}>{r.name || <span className="text-jh-mute">Cluster {i + 1}</span>}</p>
              <span className="shrink-0 font-mono text-xs text-jh-mute">{coverageOf(r.titles, postings)} of {postings.length} postings</span>
            </div>
            <p className="text-xs text-jh-mute">{r.titles.join(" · ")}</p>
          </div>
          <div className={wide ? "grid gap-x-6 gap-y-4 sm:grid-cols-2" : "space-y-4"}>
            <div>
              <div className="flex items-baseline justify-between gap-2"><label htmlFor={`${id}-name`} className="label">Name — the problem, not a title</label><span className={`font-mono text-xs ${r.name.length > CLUSTER_CAPS.name ? "text-jh-red" : "text-jh-mute"}`}>{r.name.length} / {CLUSTER_CAPS.name}</span></div>
              <input id={`${id}-name`} type="text" value={r.name} onChange={(e) => update(i, { name: e.target.value })} placeholder="Ship on time" disabled={disabled} className="field h-11 py-0" />
            </div>
            <fieldset disabled={disabled} className="min-w-0 disabled:opacity-60">
              <legend className="label">Keepers that belong</legend>
              <div className="flex flex-wrap gap-2">
                {keepers.map((k) => {
                  const on = r.axes.some((a) => lower(a) === lower(k));
                  return <button key={k} type="button" aria-pressed={on} onClick={() => update(i, { axes: on ? r.axes.filter((a) => lower(a) !== lower(k)) : [...r.axes, k] })} className={`btn-sm rounded-pill border px-3 ${on ? "border-jh-ink bg-jh-ink text-white" : "border-jh-line bg-white text-jh-ink hover:bg-jh-mist"}`}>{k}</button>;
                })}
                {!keepers.length && <p className="text-xs text-jh-mute">No keepers stored — pick them in the step before.</p>}
              </div>
            </fieldset>
            <div>
              <div className="flex items-baseline justify-between gap-2"><label htmlFor={`${id}-buys`} className="label">What the employer buys</label><span className={`font-mono text-xs ${r.buys.length > CLUSTER_CAPS.buys ? "text-jh-red" : "text-jh-mute"}`}>{r.buys.length} / {CLUSTER_CAPS.buys}</span></div>
              <input id={`${id}-buys`} type="text" value={r.buys} onChange={(e) => update(i, { buys: e.target.value })} placeholder="Predictable releases from a team that was missing dates" disabled={disabled} className="field h-11 py-0" />
            </div>
            <fieldset disabled={disabled} className="min-w-0 disabled:opacity-60" aria-label="Level">
              <legend className="label">Level — as the postings write it</legend>
              <div className="flex w-full flex-wrap gap-1 rounded-sm bg-jh-mist p-1">
                {levelOptions.map((l) => {
                  const on = r.level === l && !otherLevel[i];
                  return (
                    <label key={l} className={segment(on)}>
                      <input type="radio" name={`${id}-level`} value={l} checked={on} onChange={() => { setOtherLevel((o) => ({ ...o, [i]: false })); update(i, { level: l }); }} className="sr-only" aria-label={l} />
                      <span aria-hidden>{l}</span>
                    </label>
                  );
                })}
                <button type="button" onClick={() => setOtherLevel((o) => ({ ...o, [i]: true }))} className={segment(other && !!otherLevel[i])} aria-expanded={!!otherLevel[i]}>Other…</button>
              </div>
              {otherLevel[i] && <input type="text" value={levels.includes(r.level) ? "" : r.level} onChange={(e) => update(i, { level: e.target.value })} placeholder="As the postings write it" aria-label="Other level" disabled={disabled} className="field mt-2 h-11 py-0" />}
            </fieldset>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <button type="button" onClick={back} disabled={disabled} className={link}>‹ Back</button>
          {rowComplete(r) && <button type="button" onClick={() => setView(nextIncompleteAfter(i))} disabled={disabled} className="btn-secondary h-11">Next ›</button>}
        </div>
        <div className="flex gap-0.5" role="progressbar" aria-label="Clusters named" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={completeCount}>
          {rows.map((c, k) => <span key={`${k}:${c.name}`} className={`h-1 flex-1 rounded-pill ${rowComplete(c) ? "bg-jh-ink" : k === i ? "bg-jh-line-2" : "bg-jh-line"}`} />)}
        </div>
        <p className="font-mono text-xs text-jh-mute" role="status">{completeCount} of {rows.length} named</p>
        {children}
      </div>
    );
  }

  // ---- deck C ----
  const ranked = rows.map((r, k) => ({ r, k, cov: coverageOf(r.titles, postings) })).sort((a, b) => b.cov - a.cov);
  return (
    <div className="space-y-4" data-card data-deck="C">
      <p className="text-sm text-jh-mute">The primary&apos;s level and first title become your role on the page. The others stay as target roles.</p>
      <p className={wide ? "text-base leading-[1.75] text-jh-ink" : "text-[15px] leading-relaxed text-jh-ink"} aria-live="polite" data-statement>
        {primary ? trueNorthText(goalNow).split(northStarRole(primary)).flatMap((part, idx, all) => (idx < all.length - 1 ? [part, <strong key={idx} className="font-semibold">{northStarRole(primary)}</strong>] : [part])) : trueNorthText(goalNow)}
      </p>
      <fieldset disabled={disabled} className="min-w-0 disabled:opacity-60" aria-label="Which one is your North Star?">
        <legend className="section-label mb-1">Which one is your North Star?</legend>
        <ul className="divide-y divide-jh-line border-y border-jh-line">
          {ranked.map(({ r, k, cov }) => {
            const on = r.fit === "primary";
            const lit = landed?.item === r.name;
            return (
              <li key={`${k}:${r.name}:${lit ? landed!.tick : 0}`} className={lit ? "jh-flash" : ""}>
                <label className="flex cursor-pointer items-baseline gap-3 py-3">
                  <input type="radio" name="primary" value={String(k)} checked={on} onChange={() => pickPrimary(k)} className="h-4 w-4 shrink-0 translate-y-0.5 accent-jh-ink" aria-label={r.name} />
                  <span className="min-w-0 flex-1 text-[15px] text-jh-ink">{r.name} <span className="text-jh-mute">· {northStarRole(r)}</span></span>
                  <span className="shrink-0 font-mono text-xs text-jh-mute">{cov} of {postings.length}</span>
                </label>
              </li>
            );
          })}
        </ul>
        {rows.length === 1 && <p className="mt-1.5 text-xs text-jh-mute">One cluster is fine — the North Star is this one.</p>}
        {primaries > 1 && <p className="mt-1.5 text-xs text-jh-red" role="alert">Exactly one cluster is primary.</p>}
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <button type="button" onClick={back} disabled={disabled} className={link}>‹ Back</button>
      </div>
      {children}
    </div>
  );
}
