"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Data } from "@/lib/data";
import { allInstructors, allSlots, courseLevel } from "@/lib/data";
import { NO_FILTERS, anyFilter, parseFilters, serializeFilters, type Filters, type Sort } from "@/lib/filters";
import { failRate, fmtMean, letterTotal, meanGrade, mergeCounts } from "@/lib/grades";
import type { useCompare } from "@/lib/compare";
import type { useHidden } from "@/lib/hidden";
import type { usePlan } from "@/lib/plan";
import { courseVerdict, type useProfile, type Verdict } from "@/lib/profile";
import { useHashQuery } from "@/lib/route";
import { sectionsClash, slotFamily, slotLabel } from "@/lib/slots";
import type { Course } from "@/lib/types";
import { CourseDetail } from "./CourseDetail";
import { EligBadge } from "./Elig";
import { GradeStrip } from "./GradeStrip";
import { HideButton, hiddenDeptsText } from "./Hide";
import { MultiPick } from "./MultiPick";

type Plan = ReturnType<typeof usePlan>;
type ProfileApi = ReturnType<typeof useProfile>;
type HiddenApi = ReturnType<typeof useHidden>;

const FAMILIES = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "X"];
const LABS = ["L1", "L2", "L3", "L4", "L5", "L6", "LX"];

/** "L1" matches that lab slot exactly; "L" (older links) any lab; "2" any of 2A/2B/2C. */
const famMatch = (fam: string, slot: string) => (fam.length > 1 && fam[0] === "L" ? slot === fam : slotFamily(slot) === fam);

export function CoursesView({
  data,
  plan,
  profile,
  hide,
  compare,
  code,
  query,
  onDetails,
}: {
  data: Data;
  plan: Plan;
  profile: ProfileApi;
  hide: HiddenApi;
  compare: ReturnType<typeof useCompare>;
  code?: string;
  query: string;
  onDetails: () => void;
}) {
  const [showHidden, setShowHidden] = useState(false);
  const [f, setF, qs] = useHashQuery<Filters>(query, parseFilters, serializeFilters, "#/courses");
  const set = useCallback((patch: Partial<Filters>) => setF((x) => ({ ...x, ...patch })), [setF]);
  const searchRef = useRef<HTMLInputElement>(null);
  const link = useCallback((c?: string) => `#/courses${c ? "/" + encodeURIComponent(c) : ""}${qs ? "?" + qs : ""}`, [qs]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "Escape" && code && !document.querySelector("dialog[open]")) window.location.hash = link();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [code, link]);

  const summary = useMemo(() => {
    const m = new Map<string, { counts: Record<string, number>; mean: number | null; size: number; fail: number | null }>();
    for (const c of data.courses) {
      const offs = (data.offeringsByCode.get(c.code) ?? []).filter((o) => !o.small);
      const counts = mergeCounts(offs.map((o) => o.counts));
      m.set(c.code, { counts, mean: meanGrade(counts), size: offs.length ? letterTotal(counts) / offs.length : 0, fail: failRate(counts) });
    }
    return m;
  }, [data]);

  // the same figures from the most recent semester the course has grading statistics for, and only that one
  const latest = useMemo(() => {
    const m = new Map<string, { counts: Record<string, number>; mean: number | null; fail: number | null; semester: string }>();
    for (const c of data.courses) {
      const o = data.offeringsByCode.get(c.code)?.[0]; // newest first
      if (o) m.set(c.code, { counts: o.counts, mean: meanGrade(o.counts), fail: failRate(o.counts), semester: o.semester });
    }
    return m;
  }, [data]);
  const lastOnly = f.sort === "lastmean" || f.sort === "lastfail";

  const verdicts = useMemo(() => {
    const m = new Map<string, Verdict>();
    if (profile.has) for (const c of data.courses) m.set(c.code, courseVerdict(c.code, data, profile.profile));
    return m;
  }, [data, profile.has, profile.profile]);

  const planned = useMemo(
    () => plan.plan.map((p) => data.byCode.get(p.code)?.sections[p.section]).filter((s): s is NonNullable<typeof s> => !!s),
    [plan.plan, data],
  );

  const options = useMemo(() => {
    const levels = [...new Set(data.courses.map((c) => courseLevel(c.code)).filter((x): x is number => x != null))].sort((a, b) => a - b);
    const types = [...new Set(data.courses.map((c) => c.type).filter((x): x is string => !!x))].sort();
    const cats = [...new Set(data.courses.map((c) => c.category).filter((x): x is string => !!x))].sort();
    const deptCount = new Map<string, number>();
    for (const c of data.courses) deptCount.set(c.dept, (deptCount.get(c.dept) ?? 0) + 1);
    return { levels, types, cats, deptCount };
  }, [data]);

  const { list, hiddenHere } = useMemo(() => {
    const needle = f.q.trim().toLowerCase();
    const compact = needle.replace(/\s+/g, "");
    const out = data.courses.filter((c) => {
      if (f.depts.length && !f.depts.includes(c.dept)) return false;
      if (f.level && String(courseLevel(c.code)) !== f.level) return false;
      if (f.type && c.type !== f.type) return false;
      if (f.cat && c.category !== f.cat) return false;
      const slots = allSlots(c);
      if (f.slot && !slots.includes(f.slot)) return false;
      if (f.fams.length && !slots.some((s) => f.fams.some((x) => famMatch(x, s)))) return false;
      if (f.graded && !data.offeringsByCode.has(c.code)) return false;
      // ASC's own course category
      if (f.noadv && c.category?.startsWith("Advanced Course")) return false;
      if (f.prereg && !data.preregByCode.has(c.code)) return false;
      if (f.minor && !(data.minorsByCode.get(c.code) ?? []).some((e) => e.minor.id === f.minor)) return false;
      if (f.can && verdicts.get(c.code)?.status === "no") return false;
      if (f.fits && !plan.has(c.code) && !c.sections.some((s) => planned.every((p) => !sectionsClash(s, p)))) return false;
      if (needle) {
        const hay = `${c.code} ${c.code.replace(/\s+/g, "")} ${c.name} ${allInstructors(c).join(" ")}`.toLowerCase();
        if (!hay.includes(needle) && !hay.includes(compact)) return false;
      }
      return true;
    });
    const shown = out.filter((c) => !hide.why(c.code, c.dept));
    const hiddenHere = out.length - shown.length;
    const rows = showHidden ? out : shown;
    const s = (c: Course) => summary.get(c.code)!;
    rows.sort((a, b) => {
      if (f.sort === "name") return a.name.localeCompare(b.name);
      // no usable grades last time (never graded, or too small a class to publish) goes to the bottom
      const code = () => a.code.localeCompare(b.code, "en", { numeric: true });
      if (f.sort === "lastmean") return (latest.get(b.code)?.mean ?? -1) - (latest.get(a.code)?.mean ?? -1) || code();
      if (f.sort === "lastfail") return (latest.get(a.code)?.fail ?? 2) - (latest.get(b.code)?.fail ?? 2) || (latest.get(b.code)?.mean ?? -1) - (latest.get(a.code)?.mean ?? -1) || code();
      if (f.sort === "mean") return (s(b).mean ?? -1) - (s(a).mean ?? -1);
      if (f.sort === "size") return s(b).size - s(a).size;
      if (f.sort === "fail") return (s(a).fail ?? 2) - (s(b).fail ?? 2);
      return a.code.localeCompare(b.code, "en", { numeric: true });
    });
    return { list: rows, hiddenHere };
  }, [data, f, summary, latest, planned, plan, verdicts, hide, showHidden]);

  const selected = code ? data.byCode.get(code) : undefined;
  const toggleFam = (x: string) => set({ fams: f.fams.includes(x) ? f.fams.filter((y) => y !== x) : [...f.fams, x] });

  return (
    <div className={`courses ${selected ? "courses--open" : ""}`}>
      <div className="courses__main">
        <div className="filters">
          <input
            ref={searchRef}
            className="search"
            type="search"
            placeholder="Search code, course or professor"
            value={f.q}
            onChange={(e) => set({ q: e.target.value })}
            aria-label="Search courses"
          />
          <div className="filters__row">
            <MultiPick label="Departments" allLabel="All departments" options={data.depts} value={f.depts} onChange={(depts) => set({ depts })} counts={options.deptCount} />
            <MultiPick
              label="Hidden departments"
              allLabel="Hide departments"
              options={data.depts}
              value={hide.hidden.depts}
              onChange={hide.setDepts}
              counts={options.deptCount}
              summary={hiddenDeptsText}
              tone="hide"
            />
            <select value={f.level} onChange={(e) => set({ level: e.target.value })} aria-label="Level">
              <option value="">Any level</option>
              {options.levels.map((l) => (
                <option key={l} value={String(l)}>
                  {l}-level
                </option>
              ))}
            </select>
            <select value={f.type} onChange={(e) => set({ type: e.target.value })} aria-label="Course type">
              <option value="">Any type</option>
              {options.types.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select value={f.cat} onChange={(e) => set({ cat: e.target.value })} aria-label="Category">
              <option value="">Any category</option>
              {options.cats.map((t) => (
                <option key={t} value={t}>
                  {t.replace(/\.$/, "")}
                </option>
              ))}
            </select>
            {data.minors && (
              <select className="pick-wide" value={f.minor} onChange={(e) => set({ minor: e.target.value })} aria-label="Minor basket">
                <option value="">Any minor basket</option>
                {[...data.minors.minors]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name.replace(/ \(.*\)$/, "")} minor
                    </option>
                  ))}
              </select>
            )}
            <select value={f.sort} onChange={(e) => set({ sort: e.target.value as Sort })} aria-label="Sort">
              <option value="code">Sort by code</option>
              <option value="name">Sort by name</option>
              <option value="mean">Highest mean grade first</option>
              <option value="fail">Lowest fail rate first</option>
              <option value="lastmean">Last offering: highest mean grade</option>
              <option value="lastfail">Last offering: lowest fail rate</option>
              <option value="size">Largest classes first</option>
            </select>
          </div>
          <div className="filters__row">
            <label className="check">
              <input type="checkbox" checked={f.can} onChange={(e) => set({ can: e.target.checked })} />
              Hide ones I can&apos;t take
            </label>
            <label className="check">
              <input type="checkbox" checked={f.fits} onChange={(e) => set({ fits: e.target.checked })} />
              Fits my plan
            </label>
            <label className="check">
              <input type="checkbox" checked={f.prereg} onChange={(e) => set({ prereg: e.target.checked })} />
              In pre-registration
            </label>
            <label className="check">
              <input type="checkbox" checked={f.graded} onChange={(e) => set({ graded: e.target.checked })} />
              Has grading history
            </label>
            <label className="check">
              <input type="checkbox" checked={f.noadv} onChange={(e) => set({ noadv: e.target.checked })} />
              Hide Advanced courses
            </label>
          </div>
          <div className="slots" role="group" aria-label="Slot">
            <span className="slots__label">Slot</span>
            {FAMILIES.map((x) => (
              <button key={x} type="button" className="chip" aria-pressed={f.fams.includes(x)} onClick={() => toggleFam(x)}>
                {x}
              </button>
            ))}
            <span className="slots__label slots__label--gap">Lab</span>
            {LABS.map((x) => (
              <button key={x} type="button" className="chip" aria-pressed={f.fams.includes(x) || f.fams.includes("L")} onClick={() => toggleFam(x)}>
                {x}
              </button>
            ))}
            {f.slot && (
              <button type="button" className="chip chip--on" onClick={() => set({ slot: "" })}>
                Only {f.slot} ✕
              </button>
            )}
          </div>
        </div>

        <p className="count">
          <span>
            {list.length} of {data.courses.length} courses
          </span>
          {hiddenHere > 0 && (
            <button type="button" className="link" onClick={() => setShowHidden((x) => !x)} aria-pressed={showHidden}>
              {showHidden ? `Leave out the ${hiddenHere} hidden` : `${hiddenHere} hidden: show`}
            </button>
          )}
          {hide.any && (
            <button type="button" className="link" onClick={hide.clear}>
              Unhide all
            </button>
          )}
          {f.can && !profile.has && (
            <button type="button" className="link" onClick={onDetails}>
              Add your details to check eligibility
            </button>
          )}
          {anyFilter(f) && (
            <button type="button" className="link" onClick={() => setF({ ...NO_FILTERS, sort: f.sort })}>
              Clear filters
            </button>
          )}
        </p>

        <ul className="rows" aria-label="Courses">
          {list.length === 0 && (
            <li className="empty">
              {hiddenHere > 0 ? (
                <>
                  Only hidden courses match.{" "}
                  <button type="button" className="link" onClick={() => setShowHidden(true)}>
                    Show {hiddenHere === 1 ? "it" : `all ${hiddenHere}`}
                  </button>
                </>
              ) : (
                "No course matches these filters. Try removing a slot or a department."
              )}
            </li>
          )}
          {list.map((c) => {
            const last = latest.get(c.code);
            const s = lastOnly ? (last ?? { counts: {}, mean: null, fail: null }) : summary.get(c.code)!;
            const inPlan = plan.has(c.code);
            const profs = allInstructors(c);
            const v = verdicts.get(c.code);
            const pre = data.preregByCode.get(c.code);
            const why = hide.why(c.code, c.dept);
            return (
              <li key={c.code} className={`row ${code === c.code ? "row--on" : ""} ${why ? "row--hidden" : ""}`}>
                <a className="row__main" href={link(c.code)}>
                  <span className="row__code">
                    {c.code}
                    {v && <EligBadge v={v} />}
                  </span>
                  <span className="row__name">
                    <span>
                      {c.name}
                      {c.local && <span className="tag tag--mine">{c.local === "added" ? "Added by you" : "Edited by you"}</span>}
                      {pre?.map((e) => (
                        <span key={e.group.id} className="tag">
                          {e.group.id === "high-demand" ? "High-demand" : `${e.group.name} round`}
                        </span>
                      ))}
                    </span>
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
                    {lastOnly && last && <span className="row__sem">{last.semester}</span>}
                  </span>
                </a>
                <HideButton code={c.code} hiddenBy={why} onHide={() => hide.hideCourse(c.code)} onShow={() => hide.showCourse(c.code, c.dept)} />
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
          <CourseDetail key={selected.code} course={selected} data={data} plan={plan} profile={profile} hide={hide} compare={compare} onDetails={onDetails} link={link} onClose={() => (window.location.hash = link())} />
        </aside>
      )}
    </div>
  );
}

