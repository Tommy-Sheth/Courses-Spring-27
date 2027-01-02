"use client";
import { useMemo, useState } from "react";
import { buildOptions, NO_PREFS, type Option, type Prefs } from "@/lib/builder";
import type { Data } from "@/lib/data";
import type { usePlan } from "@/lib/plan";
import type { useProfile } from "@/lib/profile";
import { DAYS, sectionSessions, sectionSlotText } from "@/lib/slots";
import type { PlanItem, Role } from "@/lib/types";
import { WeekGrid, type Block } from "./WeekGrid";

type Plan = ReturnType<typeof usePlan>;
type ProfileApi = ReturnType<typeof useProfile>;

export const ROLE_TEXT: Record<Role, string> = { fixed: "Fixed", must: "Must", maybe: "Maybe" };
const ROLE_HELP: Record<Role, string> = {
  fixed: "Must take, in this section (core courses)",
  must: "Must take, any section",
  maybe: "Only if it fits",
};

export function RolePick({ role, onChange, code }: { role: Role; onChange: (r: Role) => void; code: string }) {
  return (
    <div className="seg seg--role" role="group" aria-label={`How much ${code} matters`}>
      {(["fixed", "must", "maybe"] as Role[]).map((r) => (
        <button key={r} type="button" aria-pressed={role === r} onClick={() => onChange(r)} title={ROLE_HELP[r]}>
          {ROLE_TEXT[r]}
        </button>
      ))}
    </div>
  );
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** What an option gives up, in words. */
function costText(o: Option, prefs: Prefs) {
  const out: { text: string; bad: boolean }[] = [];
  if (prefs.early) out.push(o.costs.early ? { text: plural(o.costs.early, "class") + " before 9:30", bad: true } : { text: "Nothing before 9:30", bad: false });
  if (prefs.friPm) out.push(o.costs.friPm ? { text: plural(o.costs.friPm, "class") + " on Friday afternoon", bad: true } : { text: "Friday afternoon free", bad: false });
  if (prefs.dayOff != null) out.push(o.costs.dayOff ? { text: plural(o.costs.dayOff, "class") + ` on ${DAYS[prefs.dayOff]}`, bad: true } : { text: `${DAYS[prefs.dayOff]} free`, bad: false });
  if (prefs.late) out.push(o.costs.late ? { text: plural(o.costs.late, "class") + " after 5 pm", bad: true } : { text: "Done by 5 pm", bad: false });
  out.push({ text: `${o.costs.days} days on campus, ${Math.round(o.costs.gapMins / 60)} h of gaps`, bad: false });
  return out;
}

/** "Build a clash-free timetable": options for the current plan, best first. */
export function Builder({ data, plan }: { data: Data; plan: Plan }) {
  const [prefs, setPrefs] = useState<Prefs>(NO_PREFS);
  const [shown, setShown] = useState(5);
  const [undo, setUndo] = useState<PlanItem[] | null>(null);
  const set = (p: Partial<Prefs>) => {
    setPrefs((x) => ({ ...x, ...p }));
    setShown(5);
  };

  const items = useMemo(
    () =>
      plan.plan
        .map((p) => {
          const course = data.byCode.get(p.code);
          return course ? { code: p.code, course, role: p.role ?? "must", section: p.section } : null;
        })
        .filter((x): x is NonNullable<typeof x> => !!x),
    [plan.plan, data],
  );
  const result = useMemo(() => (items.length ? buildOptions(items, prefs) : null), [items, prefs]);
  const maybes = items.filter((i) => i.role === "maybe").length;

  if (!items.length) return null;

  const apply = (o: Option) => {
    setUndo(plan.plan);
    const sec = new Map(o.picks.map((p) => [p.code, p.section]));
    plan.replace(plan.plan.filter((p) => !o.left.includes(p.code)).map((p) => (sec.has(p.code) ? { ...p, section: sec.get(p.code)! } : p)));
  };

  return (
    <section className="builder" aria-labelledby="builder-title">
      <h3 id="builder-title">Build a clash-free timetable</h3>
      <p className="fine">
        Mark each course above as <b>Fixed</b> (must take, this section: use it for core courses), <b>Must</b> (any section) or <b>Maybe</b> (only if it fits). Every way of
        choosing sections without a clash is listed, best first. Preferences rank options; they never hide one.
      </p>
      <p className="fine">
        The builder doesn&apos;t know which section ASC will place you in: sections marked M are for students taking the course as a minor, and S1, S2… sections are often split
        by roll number. Fix the section you&apos;re actually in.
      </p>
      <div className="builder__prefs" role="group" aria-label="Preferences">
        <label className="check">
          <input type="checkbox" checked={prefs.early} onChange={(e) => set({ early: e.target.checked })} />
          No classes before 9:30
        </label>
        <label className="check">
          <input type="checkbox" checked={prefs.friPm} onChange={(e) => set({ friPm: e.target.checked })} />
          Friday afternoon free
        </label>
        <label className="check">
          <input type="checkbox" checked={prefs.late} onChange={(e) => set({ late: e.target.checked })} />
          Done by 5 pm
        </label>
        <label className="check">
          <input type="checkbox" checked={prefs.compact} onChange={(e) => set({ compact: e.target.checked })} />
          Fewer days and gaps
        </label>
        <select value={prefs.dayOff ?? ""} onChange={(e) => set({ dayOff: e.target.value === "" ? null : Number(e.target.value) })} aria-label="Day off">
          <option value="">No day off</option>
          {DAYS.map((d, i) => (
            <option key={d} value={i}>
              Keep {d} free
            </option>
          ))}
        </select>
      </div>

      {undo && (
        <p className="notice notice--slim">
          Applied to your plan.{" "}
          <button
            type="button"
            className="link"
            onClick={() => {
              plan.replace(undo);
              setUndo(null);
            }}
          >
            Undo
          </button>
        </p>
      )}

      {result && result.blocked.length > 0 ? (
        <div className="warnbox">
          <p>
            <b>No timetable works.</b> These required courses clash in every section:
          </p>
          <ul>
            {result.blocked.map(([a, b]) => (
              <li key={a + b}>
                {a} and {b}
              </li>
            ))}
          </ul>
          <p className="fine">Make one of them a Maybe, or check whether a different section is open to you on ASC.</p>
        </div>
      ) : result && result.options.length === 0 ? (
        <div className="warnbox">
          <p>
            <b>No timetable works.</b> The Fixed and Must courses can&apos;t all fit together. Try making one a Maybe.
          </p>
        </div>
      ) : (
        result && (
          <>
            <p className="count">
              <span>
                {result.capped ? "More than " : ""}
                {result.total.toLocaleString("en-IN")} clash-free {result.total === 1 ? "choice" : "choices"}
                {maybes ? `, fitting as many of your ${maybes} Maybe ${maybes === 1 ? "course" : "courses"} as possible` : ""}
              </span>
            </p>
            <ol className="options">
              {result.options.slice(0, shown).map((o, n) => (
                <OptionCard key={n} n={n} o={o} prefs={prefs} data={data} onApply={() => apply(o)} current={o.picks.every((p) => plan.plan.find((x) => x.code === p.code)?.section === p.section) && !o.left.length} />
              ))}
            </ol>
            {result.options.length > shown && (
              <button type="button" className="btn btn--quiet" onClick={() => setShown((s) => s + 10)}>
                Show more options
              </button>
            )}
          </>
        )
      )}
    </section>
  );
}

const COLORS = ["#2E6FBF", "#1F8A70", "#8A5CC2", "#B9741A", "#B84A7A", "#3B7F9E", "#6E7F2A", "#8C5A3C", "#5A6FD6", "#A14F3B"];

function OptionCard({ n, o, prefs, data, onApply, current }: { n: number; o: Option; prefs: Prefs; data: Data; onApply: () => void; current: boolean }) {
  const [open, setOpen] = useState(n === 0);
  const blocks: Block[] = o.picks.flatMap((p, i) => {
    const sec = data.byCode.get(p.code)?.sections[p.section];
    return sec ? sectionSessions(sec).map((s) => ({ ...s, id: p.code, title: p.code, color: COLORS[i % COLORS.length] })) : [];
  });
  return (
    <li className="option">
      <div className="option__head">
        <b>Option {n + 1}</b>
        <ul className="option__costs">
          {costText(o, prefs).map((c) => (
            <li key={c.text} className={c.bad ? "warn" : ""}>
              {c.text}
            </li>
          ))}
          {o.left.length > 0 && <li className="warn">Leaves out {o.left.join(", ")}</li>}
        </ul>
        <div className="option__btns">
          <button type="button" className="link" onClick={() => setOpen((x) => !x)} aria-expanded={open}>
            {open ? "Hide" : "Show"}
          </button>
          {current ? (
            <span className="muted">Your current plan</span>
          ) : (
            <button type="button" className="btn btn--small" onClick={onApply}>
              Use this
            </button>
          )}
        </div>
      </div>
      {open && (
        <div className="option__body">
          <table className="mini">
            <tbody>
              {o.picks.map((p) => {
                const c = data.byCode.get(p.code);
                const s = c?.sections[p.section];
                return (
                  <tr key={p.code}>
                    <td>
                      <b>{p.code}</b>
                    </td>
                    <td>{s?.division || (c && c.sections.length > 1 ? `Section ${p.section + 1}` : "")}</td>
                    <td>Slot {s ? sectionSlotText(s) : "?"}</td>
                    <td className="muted">{s?.instructors.join(", ")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <WeekGrid blocks={blocks} compact />
        </div>
      )}
    </li>
  );
}

/**
 * Core courses: first-years get their division's sections straight from ASC (D1–D4, lab batches P…);
 * others see the courses their department runs in parallel sections (S1, S2…), which are usually core
 * courses split by roll number. Nothing here is a curriculum: students confirm and fix what applies.
 */
export function CorePicker({ data, plan, profile, onDetails }: { data: Data; plan: Plan; profile: ProfileApi; onDetails: () => void }) {
  const [open, setOpen] = useState(false);
  const [div, setDiv] = useState("");
  const [lab, setLab] = useState("");
  const [paste, setPaste] = useState("");
  const p = profile.profile;
  const year = Number(data.catalog.meta.semester?.match(/\d{4}/)?.[0] ?? 0);
  const spring = /spring/i.test(data.catalog.meta.semester ?? "");
  const firstYearBatch = String(spring ? year - 1 : year);
  const isFirstYear = p.batch === firstYearBatch;

  const divisions = useMemo(() => {
    const d = new Set<string>();
    const l = new Set<string>();
    for (const c of data.courses)
      for (const s of c.sections) {
        if (/^D\d+$/.test(s.division ?? "")) d.add(s.division!);
        if (/^P\d+$/.test(s.division ?? "")) l.add(s.division!);
      }
    const num = (x: string) => Number(x.slice(1));
    return { d: [...d].sort((a, b) => num(a) - num(b)), l: [...l].sort((a, b) => num(a) - num(b)) };
  }, [data]);

  const firstYear = useMemo(() => {
    if (!div && !lab) return [];
    const out: { code: string; name: string; section: number; division: string; slots: string[] }[] = [];
    for (const c of data.courses)
      c.sections.forEach((s, i) => {
        if (s.division && (s.division === div || s.division === lab)) out.push({ code: c.code, name: c.name, section: i, division: s.division, slots: s.slots });
      });
    return out;
  }, [data, div, lab]);

  const deptCore = useMemo(() => {
    if (!p.dept || isFirstYear) return [];
    return data.courses.filter((c) => c.dept === p.dept && c.sections.some((s) => /^S\d+$/.test(s.division ?? "")));
  }, [data, p.dept, isFirstYear]);

  const addFixed = (code: string, section: number) => plan.add(code, section, "fixed");

  return (
    <section className="core">
      <button type="button" className="core__toggle" onClick={() => setOpen((x) => !x)} aria-expanded={open}>
        <span>Add your core courses</span>
        <span aria-hidden>{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="core__body">
          <p className="fine">
            Core courses are compulsory for your branch, so add them as <b>Fixed</b> and the builder plans everything else around them. Your curriculum decides what is core: check it on
            ASC or with your department.
          </p>

          {isFirstYear || !p.batch ? (
            <div className="core__block">
              <h4>First year: your division</h4>
              <div className="core__pickers">
                <select value={div} onChange={(e) => setDiv(e.target.value)} aria-label="Division">
                  <option value="">Division</option>
                  {divisions.d.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
                <select value={lab} onChange={(e) => setLab(e.target.value)} aria-label="Lab batch">
                  <option value="">Lab batch</option>
                  {divisions.l.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </div>
              {firstYear.length > 0 && (
                <>
                  <ul className="core__list">
                    {firstYear.map((x) => (
                      <li key={x.code + x.section}>
                        <span>
                          <b>{x.code}</b> {x.name} <span className="muted">({x.division}, slot {sectionSlotText(x)})</span>
                        </span>
                        {plan.plan.some((q) => q.code === x.code && q.section === x.section && q.role === "fixed") ? (
                          <span className="muted">Fixed</span>
                        ) : (
                          <button type="button" className="link" onClick={() => addFixed(x.code, x.section)}>
                            Add as Fixed
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  <button type="button" className="btn btn--small" onClick={() => firstYear.forEach((x) => addFixed(x.code, x.section))}>
                    Add all {firstYear.length} as Fixed
                  </button>
                </>
              )}
              <p className="fine">These are the sections ASC lists for that division or lab batch this semester.</p>
            </div>
          ) : null}

          {!isFirstYear && (
            <div className="core__block">
              <h4>{p.dept ? `${p.dept}: courses run in parallel sections` : "Your department"}</h4>
              {!p.dept ? (
                <p className="fine">
                  <button type="button" className="link" onClick={onDetails}>
                    Add your department and batch
                  </button>{" "}
                  to see your department&apos;s likely core courses.
                </p>
              ) : deptCore.length === 0 ? (
                <p className="fine">Your department runs no course in parallel S-sections this semester. Add your core courses below.</p>
              ) : (
                <>
                  <p className="fine">Departments usually split core courses into sections (S1, S2…) by roll number. Pick your section; skip any that aren&apos;t in your curriculum.</p>
                  <ul className="core__list">
                    {deptCore.map((c) => {
                      const inPlan = plan.plan.find((q) => q.code === c.code);
                      return (
                        <li key={c.code}>
                          <span>
                            <b>{c.code}</b> {c.name}
                          </span>
                          <span className="core__secs">
                            {c.sections.map((s, i) => (
                              <button
                                key={i}
                                type="button"
                                className="chip"
                                aria-pressed={inPlan?.role === "fixed" && inPlan.section === i}
                                onClick={() => addFixed(c.code, i)}
                                title={`Slot ${sectionSlotText(s)}, ${s.instructors.join(", ") || "instructor not listed"}`}
                              >
                                {s.division || `Section ${i + 1}`}
                              </button>
                            ))}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
          )}

          <div className="core__block">
            <h4>Paste your core course codes</h4>
            <div className="core__paste">
              <input className="search" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="e.g. EE 230, EE 224, MA 214" aria-label="Core course codes" />
              <button
                type="button"
                className="btn btn--small"
                onClick={() => {
                  const codes = [...paste.toUpperCase().matchAll(/\b([A-Z]{2,4})\s?(\d{3,4}[A-Z]?)\b/g)].map((m) => `${m[1]} ${m[2]}`).filter((c) => data.byCode.has(c));
                  codes.forEach((c) => addFixed(c, plan.plan.find((q) => q.code === c)?.section ?? 0));
                  setPaste("");
                }}
              >
                Add as Fixed
              </button>
            </div>
            <p className="fine">Only courses running this semester are added. Then pick the right section in the list.</p>
          </div>
        </div>
      )}
    </section>
  );
}
