"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Data } from "@/lib/data";
import {
  creditLimit,
  eventEnds,
  filterNptel,
  NO_NFILTERS,
  nptelCredits,
  parseNFilters,
  serializeNFilters,
  shortlistCredits,
  useNptel,
  useNptelPicks,
  type NFilters,
  type NptelCourse,
  type NptelEvent,
} from "@/lib/nptel";
import { useHashQuery } from "@/lib/route";
import { fmtDate } from "./Disclaimer";
import { MultiPick } from "./MultiPick";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const PAGE = 60;

const day = (iso: string) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : "");
const weeksText = (w: number | string) => (typeof w === "number" ? `${w} weeks` : w);
const creditText = (w: number | string) => {
  const c = nptelCredits(w);
  return c ? (c[0] === c[1] ? `${c[0]} IITB credits` : `${c[0]} or ${c[1]} IITB credits`) : "";
};

const ext = { target: "_blank", rel: "noreferrer noopener" } as const;

function Dates({ events, now }: { events: NptelEvent[]; now: number | null }) {
  const next = now == null ? undefined : events.find((e) => e.key && eventEnds(e) > now);
  const left = next && now != null ? Math.max(0, Math.ceil((eventEnds(next) - now) / 86400000) - 1) : null;
  return (
    <section className="ndates" aria-labelledby="ndates-h">
      <h3 id="ndates-h">Important dates</h3>
      {next && (
        <p className="ndates__next" role="status">
          Next deadline: <b>{next.what}</b>, {next.end ? `ends ${fmtDate(next.end)}` : fmtDate(next.date)}
          {next.time ? ` at ${next.time === "17:00" ? "5 pm" : next.time}` : ""} ({left === 0 ? "today" : left === 1 ? "tomorrow" : `in ${left} days`})
        </p>
      )}
      <ol className="ndates__list">
        {events.map((e) => (
          <li key={e.date + e.what} className={[now != null && eventEnds(e) <= now ? "is-past" : "", e.key ? "is-key" : "", e === next ? "is-next" : ""].join(" ")}>
            <time dateTime={e.date}>
              {day(e.date)}
              {e.end ? ` to ${day(e.end)}` : ""}
              {e.time ? <small>{e.time === "17:00" ? "5 pm" : "10 am"}</small> : null}
            </time>
            <span>
              {e.what}
              {e.note && <small>{e.note}</small>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function NptelView({ data, query }: { data: Data; query: string }) {
  const { data: n, error } = useNptel();
  const picks = useNptelPicks();
  const [f, setF] = useHashQuery<NFilters>(query, parseNFilters, serializeNFilters, "#/nptel");
  const set = useCallback((patch: Partial<NFilters>) => setF((x) => ({ ...x, ...patch })), [setF]);
  const [shown, setShown] = useState(PAGE);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);
  useEffect(() => setShown(PAGE), [f]);

  const options = useMemo(() => {
    const groups = new Map<string, number>();
    const institutes = new Map<string, number>();
    const weeks = new Set<string>();
    const starts = new Set<string>();
    const exams = new Set<string>();
    for (const c of n?.courses ?? []) {
      c.groups.forEach((g) => groups.set(g, (groups.get(g) ?? 0) + 1));
      c.institutes.forEach((i) => institutes.set(i, (institutes.get(i) ?? 0) + 1));
      weeks.add(String(c.weeks));
      if (c.start) starts.add(c.start);
      if (c.exam) exams.add(c.exam);
    }
    return { groups, institutes, weeks: [...weeks].sort((a, b) => a.localeCompare(b, "en", { numeric: true })), starts: [...starts].sort(), exams: [...exams].sort() };
  }, [n]);

  const list = useMemo(() => filterNptel(n?.courses ?? [], f, picks.has), [n, f, picks.has]);
  const chosen = useMemo(() => Object.keys(picks.picks).map((id) => n?.courses.find((c) => c.id === id)).filter((c): c is NptelCourse => !!c), [n, picks.picks]);
  const six = useMemo(() => data.courses.filter((c) => c.credits === 6), [data]);

  if (error) return <p className="empty">Couldn&apos;t load the NPTEL list ({error}).</p>;
  if (!n) return <p className="loading">Loading NPTEL courses…</p>;

  const cr = shortlistCredits(chosen);
  const iitbName = (v: string) => {
    const code = v.trim().toUpperCase().replace(/^([A-Z]+)\s*(\d)/, "$1 $2");
    const c = data.byCode.get(code);
    return c ? `${c.code} ${c.name}` : v.trim();
  };
  const copy = async () => {
    const text = chosen
      .map((c, i) => `${i + 1}. IIT Bombay course: ${iitbName(picks.picks[c.id]) || "(fill in)"}\n   NPTEL course: ${c.name} (${c.id}, ${weeksText(c.weeks)})\n   NPTEL instructor: ${c.sme}, ${c.institutes.join(", ")}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy this:", text);
    }
  };
  const select = (label: string, key: "weeks" | "type" | "level" | "core" | "start" | "exam", all: string, opts: [string, string][]) => (
    <select value={f[key]} onChange={(e) => set({ [key]: e.target.value } as Partial<NFilters>)} aria-label={label}>
      <option value="">{all}</option>
      {opts.map(([v, t]) => (
        <option key={v} value={v}>
          {t}
        </option>
      ))}
    </select>
  );

  return (
    <div className="nptel">
      <header className="nptel__head">
        <h2>NPTEL courses, {n.term}</h2>
        <p className="muted">
          Online courses from the IITs and IISc that can count towards your degree. Enrolling is free; the proctored exam, which you need for credit, costs ₹1,000 per course.
        </p>
        <div className="nptel__cta">
          <a className="btn" href={`${BASE}/forms/nptel-enrolment-form.pdf`} download>
            Download the form to fill (PDF)
          </a>
          <a className="btn btn--quiet" href={n.links.enrol} {...ext}>
            Enrol on NPTEL
          </a>
        </div>
        <p className="notice">
          <b>Check with your department first.</b> The rules and form here come from a Spring 2027 guideline sheet and the UG Rule Book. The form is addressed to the Head of
          Physics, and some departments use their own, so confirm the form, the limits and the last date before you submit anything.
        </p>
      </header>

      <div className="nptel__info">
        <Dates events={n.events} now={now} />
        <section aria-labelledby="nsteps-h">
          <h3 id="nsteps-h">How to take one for credit</h3>
          <ol className="nsteps">
            <li>Pick a course below, usually a 12 week one. 12 weeks typically counts as 6 credits (8 in special cases), 8 weeks as 3 or 4.</li>
            <li>Find the matching 6-credit IIT Bombay course. It can be from any department and need not be running this semester.</li>
            <li>Fill the form and get the signatures of that course&apos;s IITB instructor and your faculty advisor. The DUGC approves it.</li>
            <li>Submit it to the department office, ideally before 12 January 2027.</li>
            <li>Enrol on NPTEL using your LDAP account, with your name as on your ID card. Register and pay for the exam in its window.</li>
            <li>Register for it in the semester&apos;s registration window in the Academic Calendar. Your faculty advisor approves it in consultation with the DUGC.</li>
            <li>After the course, give the office your certificate with a letter naming the course ID, course name and tag (STEM, HASMED or department elective).</li>
            <li>Check that the grade appears. A course with no grade in the approved window is removed from your registration.</li>
          </ol>
          <h4>Limits</h4>
          <ul className="nsteps">
            <li>Up to {creditLimit} credits in place of department and institute or STEM electives.</li>
            <li>Up to 24 credits, core included, for ARP and extension students, with DUGC approval. Core backlogs can&apos;t be covered otherwise.</li>
            <li>NPTEL credits count within your semester credit limit.</li>
            <li>They count towards credits but not your CPI.</li>
          </ul>
          <p className="nlinks">
            <a href={n.links.ruleBook} {...ext}>
              UG Rule Book
            </a>
            <a href={n.links.calendar} {...ext}>
              Academic Calendar
            </a>
            <a href={n.links.timeline} {...ext}>
              NPTEL timeline
            </a>
            <a href={n.links.courseList} {...ext}>
              NPTEL course list
            </a>
            <a href={n.links.swayam} {...ext}>
              SWAYAM
            </a>
            <a href={n.links.faq} {...ext}>
              NPTEL FAQ
            </a>
          </p>
        </section>
      </div>

      <div className="prereg">
        <div className="prereg__main">
          <div className="filters">
            <input className="search" type="search" placeholder="Search course, instructor, institute or ID" value={f.q} onChange={(e) => set({ q: e.target.value })} aria-label="Search NPTEL courses" />
            <div className="filters__row">
              <MultiPick label="Disciplines" allLabel="All disciplines" options={[...options.groups.keys()].sort()} value={f.groups} onChange={(groups) => set({ groups })} counts={options.groups} />
              <MultiPick label="Institutes" allLabel="All institutes" options={[...options.institutes.keys()].sort()} value={f.institutes} onChange={(institutes) => set({ institutes })} counts={options.institutes} />
              {select("Duration", "weeks", "Any duration", options.weeks.map((w) => [w, /^\d+$/.test(w) ? `${w} weeks` : w]))}
              {select("Level", "level", "UG and PG", [["UG", "UG"], ["PG", "PG"]])}
              {select("Core or elective", "core", "Core and elective", [["Core", "Core"], ["Elective", "Elective"]])}
              {select("New or rerun", "type", "New and reruns", [["New", "New"], ["Rerun", "Rerun"]])}
              {select("Start date", "start", "Any start date", options.starts.map((d) => [d, `Starts ${day(d)}`]))}
              {select("Exam date", "exam", "Any exam date", options.exams.map((d) => [d, `Exam ${day(d)}`]))}
              <select value={f.sort} onChange={(e) => set({ sort: e.target.value as NFilters["sort"] })} aria-label="Sort">
                <option value="name">Sort by name</option>
                <option value="discipline">Sort by discipline</option>
                <option value="institute">Sort by institute</option>
                <option value="id">Sort by course ID</option>
              </select>
              <label className="check">
                <input type="checkbox" checked={f.listed} onChange={(e) => set({ listed: e.target.checked })} />
                Only my shortlist
              </label>
            </div>
          </div>
          <p className="count">
            <span>
              {list.length} of {n.courses.length} courses
            </span>
            {serializeNFilters({ ...f, sort: "name" }).toString() && (
              <button type="button" className="link" onClick={() => setF({ ...NO_NFILTERS, sort: f.sort })}>
                Clear filters
              </button>
            )}
          </p>
          <ul className="prows" aria-label="NPTEL courses">
            {list.length === 0 && <li className="empty">Nothing matches. Try fewer filters.</li>}
            {list.slice(0, shown).map((c) => {
              const on = picks.has(c.id);
              return (
                <li key={c.id} className={`prow nrow ${on ? "prow--on" : ""}`}>
                  <button type="button" className={`star ${on ? "star--on" : ""}`} onClick={() => picks.toggle(c.id)} aria-pressed={on} aria-label={on ? `Remove ${c.name} from shortlist` : `Shortlist ${c.name}`}>
                    {on ? "★" : "☆"}
                  </button>
                  <div className="prow__body">
                    <div className="prow__top">
                      <span className="prow__title">
                        <b>{c.name}</b>
                      </span>
                      {c.type === "New" && <span className="tag">New</span>}
                    </div>
                    <div className="prow__facts">
                      <span>
                        {c.sme}, {c.institutes.join(", ")}
                      </span>
                      <span>{c.discipline}</span>
                    </div>
                    <div className="prow__facts">
                      <span>{weeksText(c.weeks)}</span>
                      {creditText(c.weeks) && <span>{creditText(c.weeks)}</span>}
                      <span>
                        {c.level}, {c.core.toLowerCase()}
                      </span>
                      <span>
                        {day(c.start)} to {day(c.end)}
                      </span>
                      <span>Enrol by {day(c.enrolBy)}</span>
                      <span>Exam {day(c.exam)}</span>
                      <span className="muted">{c.id}</span>
                    </div>
                    <div className="nlinks">
                      {c.join && (
                        <a href={c.join} {...ext}>
                          <b>Course page and enrolment</b>
                        </a>
                      )}
                      {c.old && (
                        <a href={c.old} {...ext}>
                          Previous run
                        </a>
                      )}
                      {c.page && (
                        <a href={c.page} {...ext}>
                          Lectures
                        </a>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {list.length > shown && (
            <div className="actions">
              <button type="button" className="btn btn--quiet" onClick={() => setShown((x) => x + PAGE)}>
                Show more ({list.length - shown} left)
              </button>
            </div>
          )}
          <p className="fine">
            From NPTEL&apos;s tentative course list, and its timeline as read on {fmtDate(n.checked)}. NPTEL can change courses and dates; check the course page before you enrol.
          </p>
        </div>

        <aside className={`prereg__side ${chosen.length ? "" : "prereg__side--empty"}`} aria-label="Your NPTEL shortlist">
          <h3>
            Your NPTEL shortlist <small className="muted">{chosen.length || ""}</small>
          </h3>
          {chosen.length === 0 ? (
            <p className="muted">Star courses to shortlist them, add the IIT Bombay course each one matches, then copy the lines into your form.</p>
          ) : (
            <>
              <p className={cr.lo > creditLimit ? "warn" : "muted"}>
                {cr.unknown === chosen.length
                  ? "4-week courses have no stated credit value: ask your department."
                  : `About ${cr.lo === cr.hi ? cr.lo : `${cr.lo} to ${cr.hi}`} of ${creditLimit} credits${cr.unknown ? `, not counting ${cr.unknown} with no stated credit value` : ""}.`}
              </p>
              <datalist id="iitb-six">
                {six.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </datalist>
              <ul className="nshort">
                {chosen.map((c) => (
                  <li key={c.id}>
                    <span>
                      <b>{c.name}</b> <small className="muted">{weeksText(c.weeks)}</small>
                    </span>
                    <label className="field">
                      Matching IITB course
                      <input type="text" list="iitb-six" value={picks.picks[c.id]} onChange={(e) => picks.match(c.id, e.target.value)} placeholder="Code, e.g. PH 444" />
                    </label>
                    <button type="button" className="link" onClick={() => picks.toggle(c.id)}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              <div className="actions">
                <button type="button" className="btn" onClick={copy}>
                  {copied ? "Copied" : "Copy for the form"}
                </button>
                <button type="button" className="link" onClick={picks.clear}>
                  Clear
                </button>
              </div>
            </>
          )}
          <p className="fine">The shortlist stays in this browser. This page never submits anything.</p>
        </aside>
      </div>
    </div>
  );
}
