import type { Data } from "./data";
import type { Minor, MinorBasket, MinorItem } from "./types";

export type ItemState = "done" | "planned" | "waived" | null;
export type ItemRow = { item: MinorItem; state: ItemState; code: string; credits: number | null; running: boolean };
export type BasketProgress = { basket: MinorBasket; rows: ItemRow[]; done: number; planned: number; credits: number; ok: boolean; need: string };
export type Progress = { baskets: BasketProgress[]; done: string[]; planned: string[]; creditsDone: number; creditsPlanned: number; unknownCredits: number; warnings: string[] };

const norm = (c: string) => c.replace(/\s+/g, "").toUpperCase();

/** Credits for a code: the guide's own figure, else ASC's running-course data. */
export const creditsOf = (data: Data, code: string, item?: MinorItem) => item?.credits ?? data.byCode.get(code)?.credits ?? null;

export function needText(b: MinorBasket) {
  if (b.all) return b.items.length === 1 ? "Compulsory" : `All ${b.items.length} compulsory`;
  const parts: string[] = [];
  if (b.min != null && b.max != null) parts.push(`${b.min} to ${b.max} courses`);
  else if (b.min != null) parts.push(`At least ${b.min} ${b.min === 1 ? "course" : "courses"}`);
  else if (b.max != null) parts.push(`At most ${b.max} ${b.max === 1 ? "course" : "courses"}`);
  if (b.minCredits != null) parts.push(`at least ${b.minCredits} credits`);
  if (b.maxCredits != null) parts.push(`at most ${b.maxCredits} credits`);
  return parts.join(", ").replace(/^a/, "A") || "Choose from here";
}

export function minorProgress(m: Minor, data: Data, doneCodes: string[], plannedCodes: string[]): Progress {
  const done = new Set(doneCodes.map(norm));
  const planned = new Set(plannedCodes.map(norm));
  const waived = new Set<string>();
  for (const [code, by] of Object.entries(m.waivers ?? {})) if (by.some((c) => done.has(norm(c)))) waived.add(code);

  const allDone = new Set<string>();
  const allPlanned = new Set<string>();
  const credit = new Map<string, number | null>();
  const baskets = m.baskets.map((b) => {
    const rows: ItemRow[] = b.items.map((item) => {
      const hitDone = item.codes.find((c) => done.has(norm(c)));
      const hitPlan = item.codes.find((c) => planned.has(norm(c)));
      const code = hitDone ?? hitPlan ?? item.codes.find((c) => data.byCode.has(c)) ?? item.codes[0];
      const state: ItemState = item.codes.some((c) => waived.has(c)) ? "waived" : hitDone ? "done" : hitPlan ? "planned" : null;
      const cr = creditsOf(data, code, item);
      if (state === "done") {
        allDone.add(code);
        credit.set(code, cr);
      }
      if (state === "planned") {
        allPlanned.add(code);
        credit.set(code, cr);
      }
      return { item, state, code, credits: cr, running: item.codes.some((c) => data.byCode.has(c)) };
    });
    const counted = rows.filter((r) => r.state === "done" || r.state === "planned" || r.state === "waived");
    const doneN = rows.filter((r) => r.state === "done" || r.state === "waived").length;
    const plannedN = rows.filter((r) => r.state === "planned").length;
    const credits = counted.reduce((s, r) => s + (r.credits ?? 0), 0);
    const n = counted.length;
    const ok = b.all
      ? rows.every((r) => r.state)
      : (b.min == null || n >= b.min) && (b.max == null || n <= b.max) && (b.minCredits == null || credits >= b.minCredits) && (b.maxCredits == null || credits <= b.maxCredits);
    return { basket: b, rows, done: doneN, planned: plannedN, credits, ok, need: needText(b) };
  });

  const warnings: string[] = [];
  for (const g of m.oneOf ?? []) {
    const hit = g.filter((c) => allDone.has(c) || allPlanned.has(c));
    if (hit.length > 1) warnings.push(`Only one of ${hit.join(", ")} counts.`);
  }
  for (const b of baskets) if (b.basket.max != null && b.rows.filter((r) => r.state).length > b.basket.max) warnings.push(`At most ${b.basket.max} from ${b.basket.name}.`);

  const sum = (set: Set<string>) => [...set].reduce((s, c) => s + (credit.get(c) ?? 0), 0);
  return {
    baskets,
    done: [...allDone],
    planned: [...allPlanned].filter((c) => !allDone.has(c)),
    creditsDone: sum(allDone),
    creditsPlanned: sum(new Set([...allPlanned].filter((c) => !allDone.has(c)))),
    unknownCredits: [...allDone, ...allPlanned].filter((c) => credit.get(c) == null).length,
    warnings,
  };
}
