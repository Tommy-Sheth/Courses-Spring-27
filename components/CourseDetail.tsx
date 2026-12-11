"use client";
import { useMemo, useState } from "react";
import type { Data } from "@/lib/data";
import { profKey } from "@/lib/data";
import { fmtMean, letterTotal, meanGrade, mergeCounts } from "@/lib/grades";
import type { usePlan } from "@/lib/plan";
import { href } from "@/lib/route";
import { sectionSessions, slotLabel } from "@/lib/slots";
import type { Course } from "@/lib/types";
import { GradeBars, GradeStrip } from "./GradeStrip";
import { WeekGrid } from "./WeekGrid";

type Plan = ReturnType<typeof usePlan>;

export function sectionName(c: Course, i: number) {
  const s = c.sections[i];
  if (!s) return "";
  const who = s.instructors.join(", ") || "instructor not listed";
  return `${s.division ? s.division + ": " : ""}slot ${slotLabel(s.slots)}, ${who}`;
}

function Names({ names }: { names: string[] }) {
  if (!names.length) return <>Not listed</>;
  return (
    <>
      {names.map((n, i) => (
        <span key={n}>
          {i > 0 && ", "}
          <a href={href({ tab: "professors", prof: profKey(n) })}>{n}</a>
        </span>
      ))}
    </>
  );
}

export function CourseDetail({ course, data, plan, onClose }: { course: Course; data: Data; plan: Plan; onClose: () => void }) {
  const offerings = useMemo(() => data.offeringsByCode.get(course.code) ?? [], [data, course.code]);
  const all = useMemo(() => mergeCounts(offerings.map((o) => o.counts)), [offerings]);
  const [view, setView] = useState<"semester" | "combined">("semester");
  const inPlan = plan.plan.find((p) => p.code === course.code);
  const [pick, setPick] = useState(inPlan?.section ?? 0);
  const sec = course.sections[pick] ?? course.sections[0];
  const blocks = sec ? sectionSessions(sec).map((s) => ({ ...s, id: course.code, title: course.code, sub: s.slot, color: "var(--accent)" })) : [];

  return (
    <article className="detail" aria-labelledby="detail-title">
      <header className="detail__head">
        <button type="button" className="link detail__close" onClick={onClose}>
          Close
        </button>
        <p className="detail__code">{course.code}</p>
        <h2 id="detail-title">{course.name}</h2>
        <p className="detail__facts">
          {[course.dept, course.credits ? `${course.credits} credits` : null, course.type, course.category?.replace(/\.$/, "")].filter(Boolean).join(", ")}
        </p>
      </header>

      <section className="detail__block">
        <div className="detail__plan">
          {course.sections.length > 1 && (
            <label className="field">
              <span>Section ({course.sections.length})</span>
              <select
                value={pick}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setPick(v);
                  if (inPlan) plan.setSection(course.code, v);
                }}
              >
                {course.sections.map((_, i) => (
                  <option key={i} value={i}>
                    {sectionName(course, i)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {inPlan ? (
            <button type="button" className="btn btn--quiet" onClick={() => plan.remove(course.code)}>
              Remove from plan
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => plan.add(course.code, pick)}>
              Add to plan
            </button>
          )}
        </div>
        {sec && (
          <>
            <dl className="kv">
              <dt>Slot</dt>
              <dd>{slotLabel(sec.slots)}</dd>
              <dt>Taught by</dt>
              <dd>
                <Names names={sec.instructors} />
              </dd>
              {sec.venue && (
                <>
                  <dt>Venue</dt>
                  <dd>{sec.venue}</dd>
                </>
              )}
              {sec.limit ? (
                <>
                  <dt>Registration limit</dt>
                  <dd>{sec.limit}</dd>
                </>
              ) : null}
            </dl>
            {blocks.length > 0 && <WeekGrid blocks={blocks} compact />}
          </>
        )}
      </section>

      <section className="detail__block">
        <div className="detail__row">
          <h3>Grading history</h3>
          {offerings.length > 1 && (
            <div className="seg" role="group" aria-label="Grading view">
              <button type="button" aria-pressed={view === "semester"} onClick={() => setView("semester")}>
                By semester
              </button>
              <button type="button" aria-pressed={view === "combined"} onClick={() => setView("combined")}>
                All combined
              </button>
            </div>
          )}
        </div>
        {offerings.length === 0 ? (
          <p className="muted">No grading statistics on record for {course.code} since Autumn 2022.</p>
        ) : view === "combined" ? (
          <>
            <p className="stat">
              <b>{fmtMean(meanGrade(all))}</b> mean grade point across {letterTotal(all)} students in {offerings.length} semester{offerings.length > 1 ? "s" : ""}
            </p>
            <GradeBars counts={all} />
          </>
        ) : (
          <ol className="history">
            {offerings.map((o) => (
              <li key={o.semKey}>
                <div className="history__top">
                  <b>{o.semester}</b>
                  <span className="history__mean">{fmtMean(meanGrade(o.counts))}</span>
                </div>
                <GradeStrip counts={o.counts} size="large" label={o.semester} />
                <div className="history__meta">
                  <span>{o.instructors.length ? <Names names={o.instructors} /> : "Instructor not recorded"}</span>
                  <span>{letterTotal(o.counts)} students</span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {(course.prereg || course.restrictions?.length || course.prerequisites || course.equivalents || course.remarks || course.instructorConsent) && (
        <section className="detail__block">
          <h3>Eligibility</h3>
          {(course.prerequisites || course.equivalents || course.instructorConsent || course.remarks) && (
            <dl className="kv">
              {course.prerequisites && (
                <>
                  <dt>Prerequisites</dt>
                  <dd>{course.prerequisites}</dd>
                </>
              )}
              {course.equivalents && (
                <>
                  <dt>Equivalent to</dt>
                  <dd>{course.equivalents}</dd>
                </>
              )}
              {course.instructorConsent && (
                <>
                  <dt>Instructor consent</dt>
                  <dd>{course.instructorConsent}</dd>
                </>
              )}
              {course.remarks && (
                <>
                  <dt>Remarks</dt>
                  <dd>{course.remarks}</dd>
                </>
              )}
            </dl>
          )}
          {course.restrictions && course.restrictions.length > 0 && (
            <>
              <h4>Who can register</h4>
              <table className="mini">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Department</th>
                    <th>Program</th>
                    <th>Rule</th>
                  </tr>
                </thead>
                <tbody>
                  {course.restrictions.map((r, i) => (
                    <tr key={i} className={r.allow ? "" : "deny"}>
                      <td>{r.batch}</td>
                      <td>{r.dept}</td>
                      <td>{r.program}</td>
                      <td>
                        {r.allow ? "Allowed" : "Denied"}
                        {r.overridable ? ", overridable" : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {course.prereg && (
            <>
              <h4>
                Pre-registration criteria{data.catalog.meta.preregSemester ? ` (as posted for ${data.catalog.meta.preregSemester})` : ""}
              </h4>
              <table className="mini">
                <thead>
                  <tr>
                    <th>Seats</th>
                    <th>Batch</th>
                    <th>Programs</th>
                    <th>Year</th>
                    <th>CPI</th>
                  </tr>
                </thead>
                <tbody>
                  {course.prereg.rules.map((r, i) => (
                    <tr key={i} className={r.allow === "Allow" ? "" : "deny"}>
                      <td>{r.max ?? "–"}</td>
                      <td>{r.batch}</td>
                      <td>{r.programs.join(", ") || r.dept || "All"}</td>
                      <td>{r.acad}</td>
                      <td>
                        {r.lo}–{r.hi}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>
      )}
    </article>
  );
}
