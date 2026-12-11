"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Data } from "@/lib/data";
import { allInstructors, allSlots, courseLevel } from "@/lib/data";
import { fmtMean, letterTotal, meanGrade, mergeCounts } from "@/lib/grades";
import type { usePlan } from "@/lib/plan";
import { go, href } from "@/lib/route";
import { sectionsClash, slotFamily, slotLabel } from "@/lib/slots";
import type { Course } from "@/lib/types";
import { CourseDetail } from "./CourseDetail";
import { GradeStrip } from "./GradeStrip";

type Plan = ReturnType<typeof usePlan>;
type Sort = "code" | "name" | "mean" | "size";

const FAMILIES = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "L", "X"];

export function CoursesView({ data, plan, code, slot }: { data: Data; plan: Plan; code?: string; slot?: string }) {
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");
  const [level, setLevel] = useState("");
  const [fams, setFams] = useState<string[]>([]);
  const [fits, setFits] = useState(false);
  const [graded, setGraded] = useState(false);
  const [sort, setSort] = useState<Sort>("code");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "Escape" && code) go({ tab: "courses", slot });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [code, slot]);

  const summary = useMemo(() => {
    const m = new Map<string, { counts: Record<string, number>; mean: number | null; size: number }>();
    for (const c of data.courses) {
      const offs = data.offeringsByCode.get(c.code) ?? [];
      const counts = mergeCounts(offs.map((o) => o.counts));
      m.set(c.code, { counts, mean: meanGrade(counts), size: offs.length ? letterTotal(counts) / offs.length : 0 });
    }
    return m;
  }, [data]);

  const planned = useMemo(
    () => plan.plan.map((p) => data.byCode.get(p.code)?.sections[p.section]).filter((s): s is NonNullable<typeof s> => !!s),
    [plan.plan, data],
  );

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const compact = needle.replace(/\s+/g, "");
    const out = data.courses.filter((c) => {
      if (dept && c.dept !== dept) return false;
      if (level && String(courseLevel(c.code)) !== level) return false;
      const slots = allSlots(c);
      if (slot && !slots.includes(slot)) return false;
      if (fams.length && !slots.some((s) => fams.includes(slotFamily(s)))) return false;
      if (graded && !data.offeringsByCode.has(c.code)) return false;
      if (fits && !plan.has(c.code) && !c.sections.some((s) => planned.every((p) => !sectionsClash(s, p)))) return false;
      if (needle) {
        const hay = `${c.code} ${c.code.replace(/\s+/g, "")} ${c.name} ${allInstructors(c).join(" ")}`.toLowerCase();
        if (!hay.includes(needle) && !hay.includes(compact)) return false;
      }
      return true;
    });
    const s = (c: Course) => summary.get(c.code)!;
    out.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "mean") return (s(b).mean ?? -1) - (s(a).mean ?? -1);
      if (sort === "size") return s(b).size - s(a).size;
      return a.code.localeCompare(b.code, "en", { numeric: true });
    });
    return out;
  }, [data, q, dept, level, fams, slot, graded, fits, sort, summary, planned, plan]);

  const selected = code ? data.byCode.get(code) : undefined;
  const levels = useMemo(() => [...new Set(data.courses.map((c) => courseLevel(c.code)).filter((x): x is number => x != null))].sort((a, b) => a - b), [data]);
  const anyFilter = q || dept || level || fams.length || slot || fits || graded;

  return (
    <div className={`courses ${selected ? "courses--open" : ""}`}>
      <div className="courses__main">
        <div className="filters">
          <input
            ref={searchRef}
            className="search"
            type="search"
            placeholder="Search a code, course name or professor ( / )"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search courses"
          />
          <div className="filters__row">
            <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department">
              <option value="">All departments</option>
              {data.depts.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Level">
              <option value="">Any level</option>
              {levels.map((l) => (
                <option key={l} value={String(l)}>
                  {l}-level
                </option>
              ))}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
              <option value="code">Sort by code</option>
              <option value="name">Sort by name</option>
              <option value="mean">Highest mean grade first</option>
              <option value="size">Largest classes first</option>
            </select>
            <label className="check">
              <input type="checkbox" checked={fits} onChange={(e) => setFits(e.target.checked)} />
              Fits my plan
            </label>
            <label className="check">
              <input type="checkbox" checked={graded} onChange={(e) => setGraded(e.target.checked)} />
              Has grading history
            </label>
          </div>
          <div className="slots" role="group" aria-label="Slot">
            <span className="slots__label">Slot</span>
            {FAMILIES.map((f) => (
              <button key={f} type="button" className="chip" aria-pressed={fams.includes(f)} onClick={() => setFams((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]))}>
                {f === "L" ? "Lab" : f}
              </button>
            ))}
            {slot && (
              <button type="button" className="chip chip--on" onClick={() => go({ tab: "courses", code })}>
                Only {slot} ✕
              </button>
            )}
          </div>
        </div>

        <p className="count">
          {list.length} of {data.courses.length} courses
          {anyFilter && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setQ("");
                setDept("");
                setLevel("");
                setFams([]);
                setFits(false);
                setGraded(false);
                if (slot) go({ tab: "courses", code });
              }}
            >
              Clear filters
            </button>
          )}
        </p>

        <ul className="rows" aria-label="Courses">
          {list.length === 0 && <li className="empty">No course matches these filters. Try removing a slot or the department.</li>}
          {list.map((c) => {
            const s = summary.get(c.code)!;
            const inPlan = plan.has(c.code);
            const profs = allInstructors(c);
            return (
              <li key={c.code} className={`row ${code === c.code ? "row--on" : ""}`}>
                <a className="row__main" href={href({ tab: "courses", code: c.code, slot })}>
                  <span className="row__code">{c.code}</span>
                  <span className="row__name">
                    {c.name}
                    <span className="row__sub">
                      {profs.slice(0, 2).join(", ") || "Instructor not listed"}
                      {profs.length > 2 ? ` +${profs.length - 2}` : ""}
                    </span>
                  </span>
                  <span className="row__slot">{slotLabel(allSlots(c))}</span>
                  <span className="row__cr">{c.credits ? `${c.credits} cr` : ""}</span>
                  <span className="row__grade">
                    <GradeStrip counts={s.counts} />
                    <span className="row__mean">{s.mean != null ? fmtMean(s.mean) : ""}</span>
                  </span>
                </a>
                <button
                  type="button"
                  className={`add ${inPlan ? "add--on" : ""}`}
                  onClick={() => plan.toggle(c.code)}
                  aria-label={inPlan ? `Remove ${c.code} from plan` : `Add ${c.code} to plan`}
                  title={inPlan ? "In your plan" : "Add to plan"}
                >
                  {inPlan ? "✓" : "+"}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {selected && (
        <aside className="courses__side">
          <CourseDetail key={selected.code} course={selected} data={data} plan={plan} onClose={() => go({ tab: "courses", slot })} />
        </aside>
      )}
    </div>
  );
}
