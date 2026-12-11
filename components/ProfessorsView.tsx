"use client";
import { useMemo, useState } from "react";
import type { Data } from "@/lib/data";
import { profKey } from "@/lib/data";
import { fmtMean, letterTotal, meanGrade, mergeCounts } from "@/lib/grades";
import { href } from "@/lib/route";
import type { Offering } from "@/lib/types";
import { GradeStrip } from "./GradeStrip";

export function ProfessorsView({ data, prof }: { data: Data; prof?: string }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? data.professors.filter((p) => p.name.toLowerCase().includes(n) || p.depts.some((d) => d.toLowerCase().includes(n))) : data.professors;
  }, [q, data]);
  const p = prof ? data.profByKey.get(prof) : undefined;
  const semester = data.catalog.meta.semester ?? "this semester";

  const byCourse = useMemo(() => {
    if (!p) return [];
    const m = new Map<string, Offering[]>();
    for (const o of p.offerings) m.set(o.code, [...(m.get(o.code) ?? []), o]);
    return [...m.entries()].map(([code, offs]) => ({ code, offs, counts: mergeCounts(offs.map((o) => o.counts)) }));
  }, [p]);
  const overall = useMemo(() => (p ? mergeCounts(p.offerings.map((o) => o.counts)) : {}), [p]);

  return (
    <div className={`profs ${p ? "profs--open" : ""}`}>
      <div className="profs__list">
        <input className="search" type="search" placeholder="Search a professor or department" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search professors" />
        <p className="count">
          {list.length} of {data.professors.length} professors
        </p>
        <ul className="plist">
          {list.slice(0, 500).map((x) => (
            <li key={x.key}>
              <a href={href({ tab: "professors", prof: x.key })} className={x.key === prof ? "on" : ""}>
                <span>{x.name}</span>
                <small>
                  {[x.teachingNow.length ? `${x.teachingNow.length} now` : "", x.offerings.length ? `${new Set(x.offerings.map((o) => o.code)).size} past` : ""].filter(Boolean).join(", ")}
                </small>
              </a>
            </li>
          ))}
          {list.length === 0 && <li className="empty">Nobody by that name. Try a surname only.</li>}
          {list.length > 500 && <li className="empty">Showing the first 500. Type a name to narrow the list.</li>}
        </ul>
      </div>

      <div className="profs__detail">
        {!p ? (
          <div className="placeholder">
            <p>Pick a professor to see what they teach in {semester} and every course they have taught since Autumn 2022, with the grades given each semester.</p>
          </div>
        ) : (
          <article>
            <header className="detail__head">
              <a className="link detail__close" href={href({ tab: "professors" })}>
                All professors
              </a>
              <h2>{p.name}</h2>
              <p className="detail__facts">{p.depts.join(", ")}</p>
            </header>

            <section className="detail__block">
              <h3>Teaching in {semester}</h3>
              {p.teachingNow.length ? (
                <ul className="links">
                  {p.teachingNow.map((c) => (
                    <li key={c}>
                      <a href={href({ tab: "courses", code: c })}>
                        <b>{c}</b> {data.byCode.get(c)?.name}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">Not listed on any running course this semester.</p>
              )}
            </section>

            <section className="detail__block">
              <h3>Past courses and grading</h3>
              {byCourse.length === 0 ? (
                <p className="muted">No graded courses on record since Autumn 2022.</p>
              ) : (
                <>
                  <p className="stat">
                    <b>{fmtMean(meanGrade(overall))}</b> mean grade point over {letterTotal(overall)} grades in {p.offerings.length} {p.offerings.length === 1 ? "course-semester" : "course-semesters"}
                  </p>
                  <GradeStrip counts={overall} size="large" label="All courses" />
                  {byCourse.map(({ code, offs, counts }) => (
                    <div key={code} className="pcourse">
                      <div className="history__top">
                        <a href={href({ tab: "courses", code })}>
                          <b>{code}</b> {offs[0].name ?? data.byCode.get(code)?.name ?? ""}
                        </a>
                        <span className="history__mean">{fmtMean(meanGrade(counts))}</span>
                      </div>
                      <ol className="history history--tight">
                        {offs.map((o) => {
                          const others = o.instructors.filter((n) => profKey(n) !== p.key);
                          return (
                            <li key={o.semKey}>
                              <span className="history__sem">{o.semester}</span>
                              <GradeStrip counts={o.counts} label={o.semester} />
                              <span className="history__mean">{fmtMean(meanGrade(o.counts))}</span>
                              <span className="history__n">{letterTotal(o.counts)}</span>
                              {others.length > 0 && <span className="history__with">with {others.join(", ")}</span>}
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  ))}
                </>
              )}
            </section>
          </article>
        )}
      </div>
    </div>
  );
}
