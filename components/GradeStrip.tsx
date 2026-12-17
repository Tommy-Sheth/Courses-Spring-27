import { GRADE_COLOR, GRADE_ORDER, letterTotal } from "@/lib/grades";

export const SERIES = ["#2E6FBF", "#C2702A", "#7A55B8"];

/**
 * The grade strip: one horizontal bar, AP/AA on the left through FR/FF on the right,
 * each segment sized by its share of letter grades.
 */
export function GradeStrip({ counts, size = "row", label }: { counts: Record<string, number>; size?: "row" | "large"; label?: string }) {
  const total = letterTotal(counts);
  if (!total) return <span className="strip strip--empty">No grades</span>;
  const desc = GRADE_ORDER.filter((g) => counts[g]).map((g) => `${g} ${counts[g]}`).join(", ");
  return (
    <span className={`strip strip--${size}`} role="img" aria-label={`${label ? label + ": " : ""}${desc}, ${total} students`} title={`${desc} (${total} students)`}>
      {GRADE_ORDER.map((g) =>
        counts[g] ? <span key={g} className="strip__seg" style={{ flexGrow: counts[g], background: GRADE_COLOR[g] }} /> : null,
      )}
    </span>
  );
}

/** Full breakdown: one labelled column per grade, used in course detail. */
export function GradeBars({ counts }: { counts: Record<string, number> }) {
  const total = letterTotal(counts);
  const present = GRADE_ORDER.filter((g) => (g !== "AP" && g !== "FF") || counts[g]);
  const max = Math.max(1, ...present.map((g) => counts[g] ?? 0));
  const others = Object.entries(counts).filter(([g]) => !(GRADE_ORDER as readonly string[]).includes(g));
  return (
    <div className="bars">
      <div className="bars__cols" role="img" aria-label={present.map((g) => `${g} ${counts[g] ?? 0}`).join(", ")}>
        {present.map((g) => {
          const n = counts[g] ?? 0;
          return (
            <div key={g} className="bars__col">
              <span className="bars__n">{n || ""}</span>
              <span className="bars__bar" style={{ height: `${(n / max) * 100}%`, background: GRADE_COLOR[g] }} />
              <span className="bars__g">{g}</span>
              <span className="bars__pct">{total ? Math.round((n / total) * 100) + "%" : ""}</span>
            </div>
          );
        })}
      </div>
      {others.length > 0 && <p className="bars__other">Also: {others.map(([g, n]) => `${g} ${n}`).join(", ")}</p>}
    </div>
  );
}

/**
 * Several courses on one chart: for each grade, one bar per course, height = share of that course's
 * letter grades, with the percentage on top (the way Berkeleytime overlays classes).
 */
export function GradeCompare({ series }: { series: { label: string; counts: Record<string, number>; color?: string }[] }) {
  const shares = series.map((s) => {
    const t = letterTotal(s.counts);
    return Object.fromEntries(GRADE_ORDER.map((g) => [g, t ? (s.counts[g] ?? 0) / t : 0]));
  });
  const present = GRADE_ORDER.filter((g) => (g !== "AP" && g !== "FF") || shares.some((x) => x[g] > 0));
  const max = Math.max(0.01, ...shares.flatMap((x) => present.map((g) => x[g])));
  return (
    <div className="gcmp">
      <ul className="gcmp__legend">
        {series.map((s, i) => (
          <li key={s.label}>
            <span className="gcmp__key" style={{ background: s.color ?? SERIES[i] }} />
            {s.label}
          </li>
        ))}
      </ul>
      <div className="gcmp__cols" role="img" aria-label={series.map((s, i) => `${s.label}: ${present.map((g) => `${g} ${Math.round(shares[i][g] * 100)}%`).join(", ")}`).join("; ")}>
        {present.map((g) => (
          <div key={g} className="gcmp__col">
            <div className="gcmp__bars">
              {series.map((s, i) => (
                <span key={s.label} className="gcmp__bar" style={{ height: `${(shares[i][g] / max) * 100}%`, background: s.color ?? SERIES[i] }} title={`${s.label}: ${g} ${Math.round(shares[i][g] * 100)}%`}>
                  <i>{shares[i][g] >= 0.005 ? Math.round(shares[i][g] * 100) : ""}</i>
                </span>
              ))}
            </div>
            <span className="gcmp__g">{g}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
