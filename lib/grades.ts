/** Letter grades in IITB order, best first. Only these count towards the mean and the strip. */
export const GRADE_ORDER = ["AP", "AA", "AB", "BB", "BC", "CC", "CD", "DD", "FR", "FF"] as const;
export type Grade = (typeof GRADE_ORDER)[number];

export const GRADE_POINTS: Record<Grade, number> = {
  AP: 10, AA: 10, AB: 9, BB: 8, BC: 7, CC: 6, CD: 5, DD: 4, FR: 0, FF: 0,
};

export const GRADE_COLOR: Record<Grade, string> = {
  AP: "#0B5D52", AA: "#12766A", AB: "#3C9479", BB: "#79B07A", BC: "#B9C46C",
  CC: "#E2BF55", CD: "#E39A43", DD: "#D46F3B", FR: "#B6402F", FF: "#8F2E25",
};

export function letterTotal(counts: Record<string, number>) {
  return GRADE_ORDER.reduce((s, g) => s + (counts[g] ?? 0), 0);
}

/** Mean grade point over letter grades only (ignores II, PP, AU, …). null if nobody got a letter. */
export function meanGrade(counts: Record<string, number>): number | null {
  const n = letterTotal(counts);
  if (!n) return null;
  return GRADE_ORDER.reduce((s, g) => s + (counts[g] ?? 0) * GRADE_POINTS[g], 0) / n;
}

export function mergeCounts(list: Record<string, number>[]) {
  const out: Record<string, number> = {};
  for (const c of list) for (const [g, n] of Object.entries(c)) out[g] = (out[g] ?? 0) + n;
  return out;
}

export function fmtMean(m: number | null) {
  return m == null ? "–" : m.toFixed(2);
}

/** Share of letter grades that are FR or FF (fails), 0–1. null if nobody got a letter. */
export function failRate(counts: Record<string, number>): number | null {
  const n = letterTotal(counts);
  return n ? ((counts.FR ?? 0) + (counts.FF ?? 0)) / n : null;
}

export function fmtPct(x: number | null) {
  if (x == null) return "–";
  const p = x * 100;
  return p > 0 && p < 1 ? "<1%" : `${Math.round(p)}%`;
}

/** The grade of the middle student (letter grades only). */
export function medianGrade(counts: Record<string, number>): Grade | null {
  const n = letterTotal(counts);
  if (!n) return null;
  let seen = 0;
  for (const g of GRADE_ORDER) {
    seen += counts[g] ?? 0;
    if (seen >= n / 2) return g;
  }
  return null;
}
