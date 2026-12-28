"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Data, PreregEntry } from "@/lib/data";
import { prefixOf } from "@/lib/data";
import { NO_PFILTERS, parsePFilters, serializePFilters, type PFilters, type PSort } from "@/lib/filters";
import { failRate, fmtMean, fmtPct, meanGrade, mergeCounts } from "@/lib/grades";
import type { useHidden } from "@/lib/hidden";
import type { usePlan } from "@/lib/plan";
import { preregVerdict, type useProfile, type Verdict } from "@/lib/profile";
import { href, useHashQuery } from "@/lib/route";
import type { useShortlist } from "@/lib/shortlist";
import { sectionsClash, slotLabel } from "@/lib/slots";
import type { Course } from "@/lib/types";
import { CodeText, RulesTable, whoText } from "./CourseDetail";
import { EligBadge } from "./Elig";
import { GradeStrip } from "./GradeStrip";
import { HideButton, hiddenDeptsText } from "./Hide";
import { MultiPick } from "./MultiPick";

type Plan = ReturnType<typeof usePlan>;
type ProfileApi = ReturnType<typeof useProfile>;
type ShortlistApi = ReturnType<typeof useShortlist>;

const ASC_PREREG = "https://portal.iitb.ac.in/asc/JSP/prereg/index.jsp";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "16 Dec 2026, 1:00 PM" (India time) → Date */
function parseCloses(s: string | null | undefined) {
  const m = s?.match(/(\d{1,2})\s+([A-Za-z]{3})\w*\s+(\d{4}),?\s+(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return null;
  let h = Number(m[4]) % 12;
  if (m[6]?.toUpperCase() === "PM") h += 12;
  if (!m[6] && Number(m[4]) === 12) h = 12;
  const mon = MONTHS.indexOf(m[2].toLowerCase());
  if (mon < 0) return null;
  return new Date(Date.UTC(Number(m[3]), mon, Number(m[1]), h, Number(m[5])) - 330 * 60000);
}

function useNow(every = 60000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

function left(ms: number) {
  if (ms <= 0) return "closed";
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (d) return `${d} day${d > 1 ? "s" : ""} ${h} h left`;
  if (h) return `${h} h ${m} min left`;
  return `${m} min left`;
}

const firstReason = (v: Verdict) => (v.checks.find((c) => c.status !== "yes") ?? v.checks[0])?.detail ?? "";

export function PreregView({
  data,
  plan,
  profile,
  shortlist,
  hide,
  query,
  onDetails,
}: {
  data: Data;
  plan: Plan;
  profile: ProfileApi;
  shortlist: ShortlistApi;
  hide: ReturnType<typeof useHidden>;
  query: string;
  onDetails: () => void;
}) {
  const [showHidden, setShowHidden] = useState(false);
  const [f, setF] = useHashQuery<PFilters>(query, parsePFilters, serializePFilters, "#/prereg");
  const set = useCallback((patch: Partial<PFilters>) => setF((x) => ({ ...x, ...patch })), [setF]);
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const now = useNow();
  const pr = data.prereg;
  const closes = useMemo(() => parseCloses(pr?.meta.closes), [pr]);

  const deptOf = useCallback((code: string) => data.byCode.get(code)?.dept ?? data.deptOfPrefix.get(prefixOf(code)) ?? "Other", [data]);
  const entries = useMemo<PreregEntry[]>(() => (pr?.groups ?? []).flatMap((group) => group.courses.map((course) => ({ group, course }))), [pr]);
  const keyOf = (e: PreregEntry) => `${e.group.id}:${e.course.code}`;

  const info = useMemo(() => {
    const m = new Map<string, { verdict: Verdict; counts: Record<string, number>; mean: number | null; fail: number | null; sems: number; course?: Course }>();
    for (const e of entries) {
      const offs = (data.offeringsByCode.get(e.course.code) ?? []).filter((o) => !o.small);
      const counts = mergeCounts(offs.map((o) => o.counts));
      m.set(keyOf(e), { verdict: preregVerdict(e.course.code, e.group.id, data, profile.profile), counts, mean: meanGrade(counts), fail: failRate(counts), sems: offs.length, course: data.byCode.get(e.course.code) });
    }
    return m;
  }, [entries, data, profile.profile]);

  const planned = useMemo(() => plan.plan.map((p) => data.byCode.get(p.code)?.sections[p.section]).filter((s): s is NonNullable<typeof s> => !!s), [plan.plan, data]);
  const fitsPlan = useCallback((c?: Course) => !c || !c.sections.length || plan.has(c.code) || c.sections.some((s) => planned.every((p) => !sectionsClash(s, p))), [planned, plan]);

  const depts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries) m.set(deptOf(e.course.code), (m.get(deptOf(e.course.code)) ?? 0) + 1);
    return { list: [...m.keys()].sort(), counts: m };
  }, [entries, deptOf]);

  const { list, hiddenHere } = useMemo(() => {
    const n = f.q.trim().toLowerCase();
    const nc = n.replace(/\s+/g, "");
    const out = entries.filter((e) => {
      if (f.group && e.group.id !== f.group) return false;
      if (f.depts.length && !f.depts.includes(deptOf(e.course.code))) return false;
      if (f.listed && !shortlist.has(e.group.id, e.course.code)) return false;
      const i = info.get(keyOf(e))!;
      if (f.can && i.verdict.status === "no") return false;
      if (f.fits && !fitsPlan(i.course)) return false;
      if (n) {
        const hay = `${e.course.code} ${e.course.code.replace(/\s+/g, "")} ${e.course.name} ${(i.course?.sections ?? []).flatMap((s) => s.instructors).join(" ")}`.toLowerCase();
        if (!hay.includes(n) && !hay.includes(nc)) return false;
      }
      return true;
    });
    const shown = out.filter((e) => !hide.why(e.course.code, deptOf(e.course.code)));
    const rows = showHidden ? out : shown;
    rows.sort((a, b) => {
      if (f.sort === "name") return a.course.name.localeCompare(b.course.name);
      if (f.sort === "seats") return (b.course.seats ?? 0) - (a.course.seats ?? 0);
      if (f.sort === "mean") return (info.get(keyOf(b))!.mean ?? -1) - (info.get(keyOf(a))!.mean ?? -1);
      if (f.sort === "lastmean") {
        const last = (x: PreregEntry) => meanGrade(data.offeringsByCode.get(x.course.code)?.[0]?.counts ?? {}) ?? -1;
        return last(b) - last(a) || a.course.code.localeCompare(b.course.code, "en", { numeric: true });
      }
      return a.course.code.localeCompare(b.course.code, "en", { numeric: true });
    });
    return { list: rows, hiddenHere: out.length - shown.length };
  }, [entries, f, info, deptOf, shortlist, fitsPlan, hide, showHidden]);

  /* shortlist, in the portal's groups */
  const chosen = useMemo(
    () =>
      (pr?.groups ?? [])
        .map((g) => ({ group: g, items: (shortlist.list[g.id] ?? []).map((code) => g.courses.find((c) => c.code === code)).filter((c): c is NonNullable<typeof c> => !!c) }))
        .filter((x) => x.items.length),
    [pr, shortlist.list],
  );
  const clashes = useMemo(() => {
    const codes = [...new Set(chosen.flatMap((x) => x.items.map((c) => c.code)))];
    const m = new Map<string, string[]>();
    for (const a of codes)
      for (const b of codes) {
        if (a >= b) continue;
        const ca = data.byCode.get(a);
        const cb = data.byCode.get(b);
        if (!ca?.sections.length || !cb?.sections.length) continue;
        if (ca.sections.every((x) => cb.sections.every((y) => sectionsClash(x, y)))) {
          m.set(a, [...(m.get(a) ?? []), b]);
          m.set(b, [...(m.get(b) ?? []), a]);
        }
      }
    return m;
  }, [chosen, data]);

  const copy = async () => {
    const text = chosen
      .map(({ group, items }) => `${group.name} (${group.how === "apply" ? "apply" : "rank in this order"})\n${items.map((c, i) => `${i + 1}. ${c.code}  ${c.name}`).join("\n")}`)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy this:", text);
    }
  };

  if (!pr) return <p className="empty">No pre-registration round is loaded. Run the pre-registration scraper, then npm run build:data.</p>;

  const counts = new Map(pr.groups.map((g) => [g.id, g.courses.length]));

  return (
    <div className="prereg">
      <div className="prereg__main">
        <header className="prereg__head">
          <div>
            <h2>Pre-registration, {pr.meta.semester}</h2>
            <p className="muted">
              {pr.meta.closes ? (
                closes && now != null && closes.getTime() <= now ? (
                  <>
                    <b>This round closed on {pr.meta.closes}</b> India time. The criteria below are kept for reference until the next round is loaded.{" "}
                  </>
                ) : (
                  <>
                    Closes <b>{pr.meta.closes}</b> India time{closes && now != null ? ` (${left(closes.getTime() - now)})` : ""}.{" "}
                  </>
                )
              ) : null}
              High-demand courses need an application each; HASMED and Minor courses are ranked by preference. Criteria as posted on ASC on {pr.meta.updated}.
            </p>
          </div>
          <a className="btn btn--quiet" href={ASC_PREREG} target="_blank" rel="noreferrer noopener">
            Open ASC
          </a>
        </header>

        <div className="filters">
          <div className="seg seg--wide" role="group" aria-label="Round">
            <button type="button" aria-pressed={!f.group} onClick={() => set({ group: "" })}>
              All <small>{entries.length}</small>
            </button>
            {pr.groups.map((g) => (
              <button key={g.id} type="button" aria-pressed={f.group === g.id} onClick={() => set({ group: g.id })}>
                {g.id === "high-demand" ? "High-demand" : g.name} <small>{counts.get(g.id)}</small>
              </button>
            ))}
          </div>
          <input className="search" type="search" placeholder="Search code, course or professor" value={f.q} onChange={(e) => set({ q: e.target.value })} aria-label="Search pre-registration courses" />
          <div className="filters__row">
            <MultiPick label="Departments" allLabel="All departments" options={depts.list} value={f.depts} onChange={(d) => set({ depts: d })} counts={depts.counts} />
            <MultiPick
              label="Hidden departments"
              allLabel="Hide departments"
              options={[...new Set([...depts.list, ...hide.hidden.depts])].sort()}
              value={hide.hidden.depts}
              onChange={hide.setDepts}
              counts={depts.counts}
              summary={hiddenDeptsText}
              tone="hide"
            />
            <select value={f.sort} onChange={(e) => set({ sort: e.target.value as PSort })} aria-label="Sort">
              <option value="code">Sort by code</option>
              <option value="name">Sort by name</option>
              <option value="seats">Most seats first</option>
              <option value="mean">Highest mean grade first</option>
              <option value="lastmean">Last offering: highest mean grade</option>
            </select>
            <label className="check">
              <input type="checkbox" checked={f.can} onChange={(e) => set({ can: e.target.checked })} />
              Hide ones I can&apos;t take
            </label>
            <label className="check">
              <input type="checkbox" checked={f.fits} onChange={(e) => set({ fits: e.target.checked })} />
              Fits my plan
            </label>
            <label className="check">
              <input type="checkbox" checked={f.listed} onChange={(e) => set({ listed: e.target.checked })} />
              Only my shortlist
            </label>
          </div>
        </div>

        <p className="count">
          <span>
            {list.length} of {entries.length} courses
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
          {!profile.has && (
            <button type="button" className="link" onClick={onDetails}>
              Add your details to see what is open to you
            </button>
          )}
          {serializePFilters({ ...f, sort: "code" }).toString() && (
            <button type="button" className="link" onClick={() => setF({ ...NO_PFILTERS, sort: f.sort })}>
              Clear filters
            </button>
          )}
        </p>

        <ul className="prows" aria-label="Pre-registration courses">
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
                "Nothing matches. Try another round or fewer filters."
              )}
            </li>
          )}
          {list.map((e) => {
            const k = keyOf(e);
            const i = info.get(k)!;
            const starred = shortlist.has(e.group.id, e.course.code);
            const inPlan = plan.has(e.course.code);
            const c = i.course;
            const isOpen = open === k;
            const dept = deptOf(e.course.code);
            const why = hide.why(e.course.code, dept);
            return (
              <li key={k} className={`prow ${starred ? "prow--on" : ""} ${why ? "row--hidden" : ""}`}>
                <button
                  type="button"
                  className={`star ${starred ? "star--on" : ""}`}
                  onClick={() => shortlist.toggle(e.group.id, e.course.code)}
                  aria-pressed={starred}
                  aria-label={starred ? `Remove ${e.course.code} from shortlist` : `Shortlist ${e.course.code}`}
                  title={starred ? "On your shortlist" : "Add to shortlist"}
                >
                  {starred ? "★" : "☆"}
                </button>
                <div className="prow__body">
                  <div className="prow__top">
                    <a href={href({ tab: "courses", code: e.course.code })} className="prow__title">
                      <b>{e.course.code}</b> {e.course.name}
                    </a>
                    {!f.group && <span className="tag">{e.group.id === "high-demand" ? "High-demand" : e.group.name}</span>}
                  </div>
                  <div className="prow__facts">
                    <span>{e.course.seats ? `${e.course.seats} seats` : "Seats not listed"}</span>
                    <span>{c ? `Slot ${slotLabel([...new Set(c.sections.flatMap((s) => s.slots))])}` : "Not in running courses"}</span>
                    {c?.credits ? <span>{c.credits} cr</span> : null}
                    <span className="prow__grade">
                      {(() => {
                        const o = f.sort === "lastmean" ? data.offeringsByCode.get(e.course.code)?.[0] : undefined;
                        const counts = f.sort === "lastmean" ? (o?.counts ?? {}) : i.counts;
                        const mean = meanGrade(counts);
                        return (
                          <>
                            <GradeStrip counts={counts} />
                            {mean != null ? `${fmtMean(mean)} mean, ${fmtPct(failRate(counts))} fail${o ? ` in ${o.semester}` : ""}` : ""}
                          </>
                        );
                      })()}
                    </span>
                  </div>
                  <div className="prow__elig">
                    <EligBadge v={i.verdict} />
                    <span className="muted">{i.verdict.status === "yes" ? "" : firstReason(i.verdict)}</span>
                    <button type="button" className="link" onClick={() => setOpen(isOpen ? null : k)} aria-expanded={isOpen}>
                      {isOpen ? "Hide criteria" : "Criteria"}
                    </button>
                  </div>
                  {isOpen && (
                    <div className="prow__more">
                      {e.course.who && (
                        <ul className="links">
                          {whoText(e.course.who).map((t, n) => (
                            <li key={n}>{t}</li>
                          ))}
                        </ul>
                      )}
                      {e.course.rules && <RulesTable rules={e.course.rules} />}
                      {c?.prerequisites && (
                        <p>
                          Prerequisites: <CodeText text={c.prerequisites} data={data} link={(x) => href({ tab: "courses", code: x })} />
                        </p>
                      )}
                      <ul className="eligbox__list">
                        {i.verdict.checks.map((ch, n) => (
                          <li key={n} className={`elig-${ch.status}`}>
                            <span className="eligbox__icon" aria-hidden>
                              {ch.status === "yes" ? "✓" : ch.status === "no" ? "✕" : "?"}
                            </span>
                            <span>
                              <b>{ch.label}.</b> {ch.detail}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
                <HideButton code={e.course.code} hiddenBy={why} onHide={() => hide.hideCourse(e.course.code)} onShow={() => hide.showCourse(e.course.code, dept)} />
                {c && (
                  <button
                    type="button"
                    className={`add ${inPlan ? "add--on" : ""}`}
                    onClick={() => plan.toggle(e.course.code, Math.max(0, c.sections.findIndex((s) => planned.every((p) => !sectionsClash(s, p)))))}
                    aria-label={inPlan ? `Remove ${e.course.code} from plan` : `Add ${e.course.code} to plan`}
                    title={inPlan ? "In your plan" : "Add to plan"}
                  >
                    {inPlan ? "✓" : "+"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <aside className={`prereg__side ${chosen.length ? "" : "prereg__side--empty"}`} aria-label="Your shortlist">
        <h3>
          Your shortlist <small className="muted">{shortlist.count || ""}</small>
        </h3>
        {chosen.length === 0 ? (
          <p className="muted">Star courses to shortlist them. Each round keeps its own order, which is the order to enter on ASC.</p>
        ) : (
          <>
            {chosen.map(({ group, items }) => (
              <div key={group.id} className="short">
                <h4>
                  {group.name} <small className="muted">{group.how === "apply" ? "apply to each" : "rank in this order"}</small>
                </h4>
                <ol className="short__list">
                  {items.map((c, n) => {
                    const v = info.get(`${group.id}:${c.code}`)?.verdict;
                    const cl = clashes.get(c.code);
                    return (
                      <li key={c.code}>
                        <span className="short__n">{n + 1}</span>
                        <span className="short__body">
                          <a href={href({ tab: "courses", code: c.code })}>
                            <b>{c.code}</b> {c.name}
                          </a>
                          {v && v.status !== "yes" && <EligBadge v={v} />}
                          {cl && <small className="warn">Clashes with {cl.join(", ")}</small>}
                        </span>
                        <span className="plan__ctl plan__ctl--row">
                          <button type="button" onClick={() => shortlist.move(group.id, c.code, -1)} disabled={n === 0} aria-label={`Move ${c.code} up`}>
                            ↑
                          </button>
                          <button type="button" onClick={() => shortlist.move(group.id, c.code, 1)} disabled={n === items.length - 1} aria-label={`Move ${c.code} down`}>
                            ↓
                          </button>
                          <button type="button" onClick={() => shortlist.toggle(group.id, c.code)} aria-label={`Remove ${c.code}`}>
                            ✕
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
            <div className="actions">
              <button type="button" className="btn" onClick={copy}>
                {copied ? "Copied" : "Copy for ASC"}
              </button>
              <button
                type="button"
                className="btn btn--quiet"
                onClick={() => {
                  for (const { items } of chosen) for (const c of items) if (data.byCode.has(c.code)) plan.add(c.code);
                }}
              >
                Add all to planner
              </button>
              <button type="button" className="link" onClick={shortlist.clear}>
                Clear
              </button>
            </div>
          </>
        )}
        <p className="fine">The shortlist stays in this browser. Applying and ranking happen on ASC; this page never submits anything.</p>
      </aside>
    </div>
  );
}
