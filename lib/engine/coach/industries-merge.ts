// The industries list under the coach's write (docs/SEARCH_TO_API_ASSESSMENT_2026-11-17.md §4 PR 4). The job writes every
// number and link; the coach writes the list back once — the member's two or three, in order, confirmed. A small model copying
// a URL mangles it, so the stored row's facts win: a sub-sector the page already holds with a source keeps its growthSignal,
// source and outlook; the model's write may only choose, order and confirm. Pure. Tested.

import type { JhgIndustry, JhgSubSector } from "../../careerops/types";

const lower = (s: string | undefined) => (s ?? "").trim().toLowerCase();

export function keepSourcedSubSectors(incoming: readonly JhgIndustry[], stored: readonly JhgIndustry[]): JhgIndustry[] {
  return incoming.map((i) => {
    const cur = stored.find((s) => lower(s.name) === lower(i.name));
    if (!cur) return i;
    const subSectors: JhgSubSector[] = (i.subSectors ?? []).map((s) => {
      const was = (cur.subSectors ?? []).find((x) => lower(x.name) === lower(s.name));
      return was?.source ? { ...s, growthSignal: was.growthSignal, source: was.source, outlook: was.outlook } : s;
    });
    return { ...i, subSectors };
  });
}
