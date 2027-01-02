"use client";
import { useMemo, useState } from "react";
import type { useCompare } from "@/lib/compare";
import type { Data } from "@/lib/data";
import { allInstructors } from "@/lib/data";
import { failRate, fmtMean, fmtPct, letterTotal, meanGrade, medianGrade, mergeCounts } from "@/lib/grades";
import type { usePlan } from "@/lib/plan";
import { courseVerdict, type useProfile } from "@/lib/profile";
import { go, href } from "@/lib/route";
import { sectionsClash, slotLabel, sectionSlotText } from "@/lib/slots";
import { CodeText, sessionText } from "./CourseDetail";
import { EligBadge } from "./Elig";
import { GradeCompare, SERIES } from "./GradeStrip";

type Plan = ReturnType<typeof usePlan>;

export function CompareView({
  data,
  plan,
  profile,
  compare,
  codes: fromLink,
  onDetails,
}: {
  data: Data;
  plan: Plan;
  profile: ReturnType<typeof useProfile>;
  compare: ReturnType<typeof useCompare>;
  codes?: string[];
  onDetails: () => void;
}) {
  const codes = (fromLink && fromLink.length ? fromLink : compare.codes).filter((c) => data.byCode.has(c));
  const courses = codes.map((c) => data.byCode.get(c)!);
  const [q, setQ] = useState("");
  const setCodes = (list: string[]) => {
    compare.set(list);
    go({ tab: "compare", codes: list });
  };

  const stats = useMemo(
    () =>
      courses.map((c) => {
        const offs = (data.offeringsByCode.get(c.code) ?? []).filter((o) => !o.small);
        const counts = mergeCounts(offs.map((o) => o.counts));
        return { counts, sems: offs.length, students: letterTotal(counts), size: offs.length ? Math.round(letterTotal(counts) / offs.length) : null };
      }),
    [courses, data],
  );

  const planned = plan.plan.map((p) => data.byCode.get(p.code)?.sections[p.section]).filter((s): s is NonNullable<typeof s> => !!s);
  const suggestions = useMemo(() => {
    const n = q.trim().toLowerCase().replace(/\s+/g, "");
    if (n.length < 2) return [];
    return data.courses.filter((c) => !codes.includes(c.code) && `${c.code.replace(/\s+/g, "")} ${c.name}`.toLowerCase().replace(/\s+/g, "").includes(n)).slice(0, 6);
  }, [q, data, codes]);

  const pairClash = (a: number, b: number) => courses[a].sections.length > 0 && courses[b].sections.length > 0 && courses[a].sections.every((x) => courses[b].sections.every((y) => sectionsClash(x, y)));

  const row = (label: string, cell: (i: number) => React.ReactNode) => (
    <tr>
      <th scope="row">{label}</th>
      {courses.map((c, i) => (
        <td key={c.code}>{cell(i)}</td>
      ))}
    </tr>
  );

  return (
    <div className="compare">
      <header className="compare__head">
        <h2>Compare courses</h2>
        <p className="muted">Up to three side by side. The link carries only the course codes, so you can share it.</p>
      </header>

      {courses.length < 3 && (
        <div className="adder compare__adder">
          <input className="search" type="search" placeholder="Add a course to compare: code or name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Add a course to compare" />
          {suggestions.length > 0 && (
            <ul className="suggest">
              {suggestions.map((c) => (
                <li key={c.code}>
                  <button
                    type="button"
                    onClick={() => {
                      setCodes([...codes, c.code]);
                      setQ("");
                    }}
                  >
                    <b>{c.code}</b>
                    <span>{c.name}</span>
                    <small>slot {slotLabel([...new Set(c.sections.flatMap((s) => s.slots))])}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {courses.length === 0 ? (
        <p className="empty">Pick courses to compare: use Compare on a course page, or search above.</p>
      ) : (
        <>
          <div className="scrollx">
            <table className="cmp">
              <thead>
                <tr>
                  <th />
                  {courses.map((c, i) => (
                    <th key={c.code} scope="col" style={{ ["--c" as string]: SERIES[i] }}>
                      <a href={href({ tab: "courses", code: c.code })} className="cmp__code">
                        {c.code}
                      </a>
                      <span className="cmp__name">{c.name}</span>
                      <span className="cmp__btns">
                        <button type="button" className={`btn btn--small ${plan.has(c.code) ? "btn--quiet" : ""}`} onClick={() => plan.toggle(c.code)}>
                          {plan.has(c.code) ? "In plan ✓" : "Add to plan"}
                        </button>
                        <button type="button" className="link" onClick={() => setCodes(codes.filter((x) => x !== c.code))}>
                          Remove
                        </button>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {row("Department", (i) => courses[i].dept)}
                {row("Credits", (i) => courses[i].credits ?? "–")}
                {row("Type", (i) => [courses[i].type, courses[i].category?.replace(/\.$/, "")].filter(Boolean).join(", ") || "–")}
                {row("Sections", (i) => (
                  <ul className="cmp__list">
                    {courses[i].sections.map((s, k) => (
                      <li key={k}>
                        {s.division ? <b>{s.division}: </b> : null}
                        slot {sectionSlotText(s)}
                        <br />
                        <small className="muted">{sessionText(s) || "No times listed"}</small>
                      </li>
                    ))}
                  </ul>
                ))}
                {row("Professors", (i) => allInstructors(courses[i]).join(", ") || "Not listed")}
                {row("Can I take it?", (i) =>
                  profile.has ? (
                    <EligBadge v={courseVerdict(courses[i].code, data, profile.profile)} full />
                  ) : (
                    <button type="button" className="link" onClick={onDetails}>
                      Add my details
                    </button>
                  ),
                )}
                {row("Prerequisites", (i) => (courses[i].prerequisites ? <CodeText text={courses[i].prerequisites!} data={data} link={(c) => href({ tab: "courses", code: c })} /> : "None listed"))}
                {row("Pre-registration", (i) =>
                  (data.preregByCode.get(courses[i].code) ?? []).map((e) => `${e.group.name}${e.course.seats ? `, ${e.course.seats} seats` : ""}`).join("; ") || "–",
                )}
                {row("Minor baskets", (i) =>
                  (data.minorsByCode.get(courses[i].code) ?? []).map((e) => (
                    <a key={e.minor.id} className="tag tag--minor" href={href({ tab: "minors", minor: e.minor.id })}>
                      {e.minor.name.replace(/ \(.*\)$/, "")}
                    </a>
                  )),
                )}
                {row("Mean grade", (i) => (stats[i].students ? <b>{fmtMean(meanGrade(stats[i].counts))}</b> : "No record"))}
                {row("Median grade", (i) => medianGrade(stats[i].counts) ?? "–")}
                {row("Fail (FR/FF)", (i) => fmtPct(failRate(stats[i].counts)))}
                {row("Typical class", (i) => (stats[i].size ? `${stats[i].size} students` : "–"))}
                {row("On record", (i) => (stats[i].sems ? `${stats[i].sems} semesters, ${stats[i].students} grades` : "No grading history"))}
                {row("Fits your plan", (i) =>
                  plan.has(courses[i].code) ? (
                    "In your plan"
                  ) : courses[i].sections.some((s) => planned.every((p) => !sectionsClash(s, p))) ? (
                    "Yes, a section fits"
                  ) : (
                    <span className="warn">Clashes with your plan</span>
                  ),
                )}
                {courses.length > 1 &&
                  row("Clashes here", (i) => {
                    const w = courses.map((_, j) => j).filter((j) => j !== i && pairClash(i, j));
                    return w.length ? <span className="warn">With {w.map((j) => courses[j].code).join(", ")} in every section</span> : "No";
                  })}
              </tbody>
            </table>
          </div>

          {stats.some((s) => s.students) && (
            <section className="cmp__chart">
              <h3>Grade distribution, all semesters on record</h3>
              <GradeCompare series={courses.map((c, i) => ({ label: `${c.code} (${stats[i].students} grades)`, counts: stats[i].counts, color: SERIES[i] })).filter((_, i) => stats[i].students)} />
              <p className="fine">Share of letter grades in each course. Classes under 5 students are left out for privacy.</p>
            </section>
          )}
        </>
      )}
    </div>
  );
}
