"use client";
import { useMemo, useState } from "react";
import type { Data, PreregEntry } from "@/lib/data";
import { profKey } from "@/lib/data";
import type { useCompare } from "@/lib/compare";
import { failRate, fmtMean, fmtPct, letterTotal, meanGrade, medianGrade, mergeCounts } from "@/lib/grades";
import type { useHidden } from "@/lib/hidden";
import type { usePlan } from "@/lib/plan";
import { courseVerdict, type useProfile } from "@/lib/profile";
import { href } from "@/lib/route";
import { DAYS, fmtTime, sectionSessions, sectionSlotText } from "@/lib/slots";
import { ascOf } from "@/lib/overrides";
import type { Course, Offering, RoundRule, WhoMatch, WhoRule } from "@/lib/types";
import { useCourseText } from "@/lib/descriptions";
import { fmtDate, reportUrl } from "./Disclaimer";
import { EligBox } from "./Elig";
import { CountsToward } from "./MinorsView";
import { GradeBars, GradeStrip } from "./GradeStrip";
import { WeekGrid } from "./WeekGrid";

type Plan = ReturnType<typeof usePlan>;
type ProfileApi = ReturnType<typeof useProfile>;

/** Shown on a course the student edited or added by hand: says so, and what ASC lists for comparison. */
function MineBox({ data, course }: { data: Data; course: Course }) {
  const asc = ascOf(data, course.code);
  const line = (c: Course) => c.sections.map((s) => [s.division, `slot ${sectionSlotText(s)}`, s.instructors.join(", "), [...new Set(sectionSessions(s).map((x) => x.venue).filter(Boolean))].join(", ")].filter(Boolean).join(" · ")).join(" | ");
  return (
    <div className="disagree" role="note">
      <h3>{course.local === "added" ? "You added this course by hand" : "You edited this course"}</h3>
      <p>
        {course.local === "added"
          ? "It isn't from ASC and isn't checked against ASC's rules. It only exists on this device."
          : "The details below are yours where you changed them; the rest, including who may register, is still ASC's. This is only on this device."}
      </p>
      {course.myNote && <p>Your remark: {course.myNote}</p>}
      {asc && <p>ASC lists: {line(asc) || "no schedule"}</p>}
      <p>
        <a href={href({ tab: "planner" })}>Change or undo it in the Planner</a>
      </p>
    </div>
  );
}

export function sectionName(c: Course, i: number) {
  const s = c.sections[i];
  if (!s) return "";
  const who = s.instructors.join(", ") || "instructor not listed";
  return `${s.division ? s.division + ": " : ""}slot ${sectionSlotText(s)}, ${who}`;
}

/** "Mon Thu 9:30–10:25, Wed 11:05–12:30" */
export function sessionText(sec: Course["sections"][number]) {
  const groups = new Map<string, number[]>();
  for (const s of sectionSessions(sec)) {
    const k = `${fmtTime(s.start)}–${fmtTime(s.end)}`;
    groups.set(k, [...(groups.get(k) ?? []), s.day]);
  }
  return [...groups]
    .map(([t, days]) => `${[...new Set(days)].sort().map((d) => DAYS[d]).join(" ")} ${t}`)
    .join(", ");
}

export function Names({ names }: { names: string[] }) {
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

/** Course codes inside free text become links when the course runs this semester. */
export function CodeText({ text, data, link }: { text: string; data: Data; link: (code: string) => string }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(/\b([A-Z]{2,4})\s?(\d{3,4}[A-Z]?)\b/g)) {
    const code = `${m[1]} ${m[2]}`;
    parts.push(text.slice(last, m.index));
    parts.push(
      data.byCode.has(code) ? (
        <a key={m.index} href={link(code)}>
          {m[0]}
        </a>
      ) : (
        <b key={m.index}>{m[0]}</b>
      ),
    );
    last = (m.index ?? 0) + m[0].length;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}

const whoLine = (m: WhoMatch) => [m.program, m.dept, m.batch && `batch ${m.batch}`].filter(Boolean).join(", ");
export function whoText(rules: WhoRule[]) {
  return rules.map((r) => {
    const sec = r.section ? `Section ${r.section}: ` : "";
    if (r.mode === "all") return `${sec}Everyone`;
    return `${sec}${r.mode === "only" ? "Only" : "Everyone except"}: ${r.match.map(whoLine).join("; ")}`;
  });
}
const all = (xs: (string | number)[]) => (xs.length ? xs.join(", ") : "All");

export function RulesTable({ rules }: { rules: RoundRule[] }) {
  return (
    <div className="scrollx">
      <table className="mini">
        <thead>
          <tr>
            <th>Rule</th>
            <th>Batch</th>
            <th>Department</th>
            <th>Programme</th>
            <th>Standing</th>
            <th>CPI</th>
            <th>Seats</th>
          </tr>
        </thead>
        <tbody>
          {rules.map((r, i) => (
            <tr key={i} className={r.allow ? "" : "deny"}>
              <td>{r.allow ? "Allow" : "Deny"}</td>
              <td>{all(r.batches)}</td>
              <td>{all(r.depts)}</td>
              <td>{all(r.programs)}</td>
              <td>{all(r.standing)}</td>
              <td>{r.cpi[0] <= 0 && r.cpi[1] >= 10 ? "Any" : `${r.cpi[0]}–${r.cpi[1]}`}</td>
              <td>{r.seats ?? "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PortalBlock({ entries, data }: { entries: PreregEntry[]; data: Data }) {
  const meta = data.prereg?.meta;
  return (
    <>
      {entries.map(({ group, course }) => (
        <div key={group.id} className="portal">
          <h4>
            Pre-registration{meta ? `, ${meta.semester}` : ""}: {group.name}
          </h4>
          <p className="muted portal__facts">
            {course.seats ? `${course.seats} seats. ` : ""}
            {group.how === "apply" ? "Apply on ASC" : "Rank it among your preferences on ASC"}
            {meta?.closes ? ` before ${meta.closes}.` : "."}{" "}
            <a href={href({ tab: "prereg", query: new URLSearchParams({ g: group.id, q: course.code }).toString() })}>Open in Pre-registration</a>
          </p>
          {course.who && (
            <ul className="links">
              {whoText(course.who).map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          )}
          {course.rules && <RulesTable rules={course.rules} />}
        </div>
      ))}
    </>
  );
}

/** Each current professor's past runs of this course. Grade counts are for the whole course that semester. */
function ByProfessor({ course, offerings }: { course: Course; offerings: Offering[] }) {
  const rows = useMemo(() => {
    const now = new Map<string, { name: string; secs: string[] }>();
    for (const s of course.sections) {
      for (const n of s.instructors) {
        const k = profKey(n);
        const r = now.get(k) ?? { name: n, secs: [] };
        r.secs.push(s.division || (course.sections.length > 1 ? `slot ${sectionSlotText(s)}` : ""));
        now.set(k, r);
      }
    }
    return [...now.entries()].map(([k, r]) => {
      const mine = offerings.filter((o) => o.instructors.some((n) => profKey(n) === k));
      const graded = mine.filter((o) => !o.small);
      const counts = mergeCounts(graded.map((o) => o.counts));
      return { key: k, name: r.name, secs: r.secs.filter(Boolean), runs: mine.length, alone: mine.filter((o) => o.instructors.length === 1).length, students: letterTotal(counts), mean: meanGrade(counts), fail: failRate(counts), hidden: mine.length - graded.length };
    });
  }, [course, offerings]);
  if (!rows.length) return null;
  return (
    <>
      <h4>This semester&apos;s professors, on this course before</h4>
      <div className="scrollx">
        <table className="mini mini--num">
          <thead>
            <tr>
              <th>Professor</th>
              <th>Semesters</th>
              <th>Students</th>
              <th>Mean</th>
              <th>Fail</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>
                  <a href={href({ tab: "professors", prof: r.key })}>{r.name}</a>
                  {r.secs.length > 0 && <small className="muted"> ({r.secs.join(", ")})</small>}
                </td>
                {r.runs ? (
                  <>
                    <td>
                      {r.runs}
                      {r.runs > r.alone && <small className="muted"> ({r.runs - r.alone} shared)</small>}
                    </td>
                    <td>{r.students || "–"}</td>
                    <td>{fmtMean(r.mean)}</td>
                    <td>{fmtPct(r.fail)}</td>
                  </>
                ) : (
                  <td colSpan={4} className="muted">
                    First time on this course since Autumn 2022
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="fine">ASC publishes grades per course, not per section, so a shared semester counts every section that ran.</p>
    </>
  );
}

/** Hide or bring back this course or its whole department. */
const LONG = 700;

/** Description and reading list from ASC's Course Syllabus page. */
function CourseAbout({ course, data, link }: { course: Course; data: Data; link: (code: string) => string }) {
  const { text, done } = useCourseText(course.code);
  const [open, setOpen] = useState(false);
  if (!done) return <p className="fine">Loading the course description…</p>;
  if (!text) return <p className="fine">ASC has no description for this course.</p>;
  const desc = text.d ?? "";
  const long = desc.length > LONG && !open;
  const shown = long ? desc.slice(0, desc.lastIndexOf(" ", LONG)) + "…" : desc;
  return (
    <>
      {desc ? (
        <div className="ctext">
          {shown.split("\n").map((para, i) => (
            <p key={i}>
              <CodeText text={para} data={data} link={link} />
            </p>
          ))}
          {desc.length > LONG && (
            <button type="button" className="link" onClick={() => setOpen(!open)} aria-expanded={open}>
              {open ? "Show less" : "Read the whole description"}
            </button>
          )}
        </div>
      ) : (
        <p className="fine">ASC lists references but no description for this course.</p>
      )}
      {text.r && (
        <details className="more">
          <summary>Texts and references</summary>
          <div className="ctext ctext--refs">
            {text.r.split("\n").map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </div>
        </details>
      )}
      <p className="fine">
        From ASC&rsquo;s course syllabus page{text.updated ? `, which ASC last changed on ${fmtDate(text.updated)}` : ""}
        {text.half ? ". ASC marks it a half-semester course" : ""}. The course may be taught differently this semester.
      </p>
    </>
  );
}

function HideLine({ course, hide }: { course: Course; hide: ReturnType<typeof useHidden> }) {
  const why = hide.why(course.code, course.dept);
  const b = (text: string, on: () => void) => (
    <button type="button" className="link" onClick={on}>
      {text}
    </button>
  );
  return (
    <p className="detail__hide">
      {why === "course" ? (
        <>Hidden from your lists. {b("Show it again", () => hide.showCourse(course.code, course.dept))}</>
      ) : why === "dept" ? (
        <>
          Hidden with the rest of {course.dept}. {b("Show this one", () => hide.showCourse(course.code, course.dept))} · {b(`Show all of ${course.dept}`, () => hide.showDept(course.dept))}
        </>
      ) : (
        <>
          {b("Hide this course", () => hide.hideCourse(course.code))} · {b(`Hide all ${course.dept} courses`, () => hide.hideDept(course.dept))}
        </>
      )}
    </p>
  );
}

export function CourseDetail({
  course,
  data,
  plan,
  profile,
  hide,
  compare,
  onDetails,
  link,
  onClose,
}: {
  course: Course;
  data: Data;
  plan: Plan;
  profile: ProfileApi;
  hide: ReturnType<typeof useHidden>;
  compare: ReturnType<typeof useCompare>;
  onDetails: () => void;
  link: (code: string) => string;
  onClose: () => void;
}) {
  const offerings = useMemo(() => data.offeringsByCode.get(course.code) ?? [], [data, course.code]);
  const graded = useMemo(() => offerings.filter((o) => !o.small), [offerings]);
  const [semPick, setSemPick] = useState("");
  const [profPick, setProfPick] = useState("");
  const profOptions = useMemo(() => [...new Map(graded.flatMap((o) => o.instructors.map((n) => [profKey(n), n] as const))).entries()].sort((a, b) => a[1].localeCompare(b[1])), [graded]);
  const chosen = useMemo(
    () => graded.filter((o) => (!semPick || o.semKey === semPick) && (!profPick || o.instructors.some((n) => profKey(n) === profPick))),
    [graded, semPick, profPick],
  );
  const combined = useMemo(() => mergeCounts(chosen.map((o) => o.counts)), [chosen]);
  const inPlan = plan.plan.find((p) => p.code === course.code);
  const [pick, setPick] = useState(inPlan?.section ?? 0);
  const sec = course.sections[pick] ?? course.sections[0];
  const blocks = sec ? sectionSessions(sec).map((s) => ({ ...s, id: course.code, title: course.code, sub: s.slot, color: "var(--accent)" })) : [];
  const verdict = useMemo(() => courseVerdict(course.code, data, profile.profile), [course.code, data, profile.profile]);
  const portal = data.preregByCode.get(course.code) ?? [];
  const minClass = data.grades.meta.minClass ?? 5;

  return (
    <article className="detail" aria-labelledby="detail-title">
      <header className="detail__head">
        <button type="button" className="link detail__close" onClick={onClose}>
          Close
        </button>
        <nav className="crumbs" aria-label="Breadcrumb">
          <span>{data.catalog.meta.semester}</span> <span aria-hidden>›</span> <span>{course.dept}</span> <span aria-hidden>›</span> <span>{course.code}</span>
        </nav>
        <p className="detail__code">{course.code}</p>
        <h2 id="detail-title">{course.name}</h2>
        <p className="detail__facts">
          {[course.dept, course.credits ? `${course.credits} credits` : null, course.type, course.category?.replace(/\.$/, "")].filter(Boolean).join(", ")}
        </p>
        {course.local && <MineBox data={data} course={course} />}
        <CountsToward data={data} code={course.code} />
        <p className="detail__tools">
          <button type="button" className="link" onClick={() => compare.toggle(course.code)} aria-pressed={compare.has(course.code)}>
            {compare.has(course.code) ? "Comparing ✓" : `Compare${compare.codes.length ? ` (${compare.codes.length}/3)` : ""}`}
          </button>
          {compare.codes.length > 0 && (
            <a href={href({ tab: "compare", codes: compare.has(course.code) ? compare.codes : [...compare.codes.slice(-2), course.code] })}>Open comparison</a>
          )}
        </p>
        <HideLine course={course} hide={hide} />
      </header>

      <section className="detail__block">
        <h3>About the course</h3>
        <CourseAbout course={course} data={data} link={link} />
      </section>

      <section className="detail__block">
        <div className="detail__row">
          <h3>This semester</h3>
          {inPlan ? (
            <button type="button" className="btn btn--quiet btn--small" onClick={() => plan.remove(course.code)}>
              Remove from plan
            </button>
          ) : (
            <button type="button" className="btn btn--small" onClick={() => plan.add(course.code, pick)}>
              Add to plan
            </button>
          )}
        </div>
        {course.sections.length === 0 ? (
          <p className="muted">ASC lists no sections.</p>
        ) : (
          <div className="scrollx">
            <table className="sections">
              <thead>
                <tr>
                  {course.sections.length > 1 && (
                    <th>
                      <span className="sr">Use</span>
                    </th>
                  )}
                  <th>Section</th>
                  <th>Slot</th>
                  <th>Days and times</th>
                  <th>Venue</th>
                  <th>Professors</th>
                  <th>Limit</th>
                </tr>
              </thead>
              <tbody>
                {course.sections.map((s, i) => (
                  <tr key={i} className={i === pick ? "is-on" : ""}>
                    {course.sections.length > 1 && (
                      <td>
                        <input
                          type="radio"
                          name={`sec-${course.code}`}
                          checked={i === pick}
                          onChange={() => {
                            setPick(i);
                            if (inPlan) plan.setSection(course.code, i);
                          }}
                          aria-label={`Use ${sectionName(course, i)}`}
                        />
                      </td>
                    )}
                    <td>{s.division || (course.sections.length > 1 ? i + 1 : "–")}</td>
                    <td>{sectionSlotText(s)}</td>
                    <td>{sessionText(s) || "–"}</td>
                    <td>{s.venue ? s.venue.replace(/^Class Room\s*:\s*/i, "") : "–"}</td>
                    <td>
                      <Names names={s.instructors} />
                    </td>
                    <td>{s.limit || "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {course.sections.length > 1 && <p className="fine">The week below shows the chosen section{inPlan ? "; choosing another updates your plan" : ""}.</p>}
        {blocks.length > 0 && <WeekGrid blocks={blocks} compact />}
      </section>

      <section className="detail__block">
        <h3>Can I take it?</h3>
        <EligBox v={verdict} has={profile.has} onDetails={onDetails} />
        {(course.prerequisites || course.equivalents || course.instructorConsent || course.remarks) && (
          <dl className="kv">
            {course.prerequisites && (
              <>
                <dt>Prerequisites</dt>
                <dd>
                  <CodeText text={course.prerequisites} data={data} link={link} />
                </dd>
              </>
            )}
            {course.equivalents && (
              <>
                <dt>Equivalent to</dt>
                <dd>
                  <CodeText text={course.equivalents} data={data} link={link} />
                </dd>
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
        {portal.length > 0 && <PortalBlock entries={portal} data={data} />}
        {course.restrictions && course.restrictions.length > 0 && (
          <details className="more">
            <summary>Registration restrictions ({course.restrictions.length} rows)</summary>
            <div className="scrollx">
              <table className="mini">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Department</th>
                    <th>Programme</th>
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
            </div>
          </details>
        )}
      </section>

      <section className="detail__block">
        <h3>Grading history</h3>
        {offerings.length === 0 ? (
          <p className="muted">No grading statistics on record for {course.code} since Autumn 2022.</p>
        ) : (
          <>
            {graded.length > 0 && (
              <>
                <div className="gfilter">
                  <select value={semPick} onChange={(e) => setSemPick(e.target.value)} aria-label="Semester">
                    <option value="">All semesters ({graded.length})</option>
                    {graded.map((o) => (
                      <option key={o.semKey} value={o.semKey}>
                        {o.semester}
                      </option>
                    ))}
                  </select>
                  {profOptions.length > 1 && (
                    <select value={profPick} onChange={(e) => setProfPick(e.target.value)} aria-label="Professor">
                      <option value="">All professors</option>
                      {profOptions.map(([k, n]) => (
                        <option key={k} value={k}>
                          {n}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                {chosen.length === 0 ? (
                  <p className="muted">No semester matches both choices.</p>
                ) : (
                  <>
                    <p className="stat">
                      Mean <b>{fmtMean(meanGrade(combined))}</b> · Median <b>{medianGrade(combined) ?? "–"}</b> · Fail <b>{fmtPct(failRate(combined))}</b> ·{" "}
                      {letterTotal(combined)} grades over {chosen.length} {chosen.length === 1 ? "semester" : "semesters"}
                    </p>
                    <GradeBars counts={combined} />
                  </>
                )}
              </>
            )}
            <h4>Semester by semester</h4>
            <ol className="history">
              {offerings.map((o) => (
                <li key={o.semKey}>
                  <div className="history__top">
                    <b>{o.semester}</b>
                    <span className="history__mean">{o.small ? "" : fmtMean(meanGrade(o.counts))}</span>
                  </div>
                  {o.small ? (
                    <p className="history__small">Fewer than {minClass} students: grades hidden for privacy</p>
                  ) : (
                    <GradeStrip counts={o.counts} size="large" label={o.semester} />
                  )}
                  <div className="history__meta">
                    <span>{o.instructors.length ? <Names names={o.instructors} /> : "Instructor not recorded"}</span>
                    {!o.small && (
                      <span>
                        {letterTotal(o.counts)} students, {fmtPct(failRate(o.counts))} fail
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
        {offerings.length > 0 && <ByProfessor course={course} offerings={offerings} />}
      </section>
      <p className="fine detail__report">
        Checks here are a guide: confirm on ASC.{" "}
        <a href={reportUrl(course.code)} target="_blank" rel="noreferrer noopener">
          Something wrong? Report a mistake
        </a>
      </p>
    </article>
  );
}

