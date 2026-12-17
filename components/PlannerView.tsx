"use client";
import { useEffect, useMemo, useState } from "react";
import type { Data } from "@/lib/data";
import { allInstructors, profKey } from "@/lib/data";
import { buildIcs, download, timetablePng, type ExportItem } from "@/lib/export";
import { failRate, fmtMean, fmtPct, meanGrade, mergeCounts } from "@/lib/grades";
import { planFromHash, planToParam, type usePlan } from "@/lib/plan";
import type { useProfile } from "@/lib/profile";
import { go, href } from "@/lib/route";
import { overlaps, sectionSessions, sectionsClash, slotLabel } from "@/lib/slots";
import { Builder, CorePicker, RolePick } from "./Builder";
import { sectionName } from "./CourseDetail";
import { MinorProgressSummary } from "./MinorsView";
import { GradeStrip } from "./GradeStrip";
import { WeekGrid, type Block } from "./WeekGrid";

type Plan = ReturnType<typeof usePlan>;

const COLORS = ["#2E6FBF", "#1F8A70", "#8A5CC2", "#B9741A", "#B84A7A", "#3B7F9E", "#6E7F2A", "#8C5A3C", "#5A6FD6", "#A14F3B"];

export function PlannerView({ data, plan, profile, hash, onDetails }: { data: Data; plan: Plan; profile: ReturnType<typeof useProfile>; hash: string; onDetails: () => void }) {
  const [q, setQ] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [first, setFirst] = useState("2027-01-04");
  const [last, setLast] = useState("2027-04-30");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const shared = useMemo(() => planFromHash(hash), [hash]);

  const items = useMemo(
    () =>
      plan.plan
        .map((p, i) => {
          const course = data.byCode.get(p.code);
          const sec = course?.sections[p.section] ?? course?.sections[0];
          return course && sec ? { ...p, course, sec, color: COLORS[i % COLORS.length] } : null;
        })
        .filter((x): x is NonNullable<typeof x> => !!x),
    [plan.plan, data],
  );
  const missing = plan.plan.filter((p) => !data.byCode.has(p.code));

  const clashWith = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const a of items) for (const b of items) if (a.code !== b.code && sectionsClash(a.sec, b.sec)) m.set(a.code, [...(m.get(a.code) ?? []), b.code]);
    return m;
  }, [items]);

  const blocks: Block[] = useMemo(
    () =>
      items.flatMap((it) =>
        sectionSessions(it.sec).map((s) => ({
          ...s,
          id: it.code,
          title: it.code,
          sub: `${s.slot}${s.venue ? ", " + s.venue : ""}`,
          color: it.color,
          clash: items.some((o) => o.code !== it.code && sectionSessions(o.sec).some((x) => overlaps(x, s))),
        })),
      ),
    [items],
  );

  const credits = items.reduce((s, it) => s + (it.course.credits ?? 0), 0);
  const unknownCredits = items.filter((it) => !it.course.credits).length;

  const suggestions = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (n.length < 2) return [];
    const c = n.replace(/\s+/g, "");
    return data.courses
      .filter((x) => !plan.has(x.code))
      .filter((x) => {
        const hay = `${x.code.replace(/\s+/g, "").toLowerCase()} ${x.name.toLowerCase()} ${allInstructors(x).join(" ").toLowerCase()}`;
        return hay.includes(c) || hay.includes(n);
      })
      .slice(0, 8)
      .map((x) => ({ course: x, clashes: items.length > 0 && x.sections.every((s) => items.some((it) => sectionsClash(s, it.sec))) }));
  }, [q, data, plan, items]);

  useEffect(() => setQ(""), [plan.plan.length]);

  const asText = () =>
    items
      .map((it, i) => `${i + 1}. ${it.code}  ${it.course.name}  [slot ${slotLabel(it.sec.slots)}]  ${it.sec.instructors.join(", ")}${it.sec.division ? "  (" + it.sec.division + ")" : ""}`)
      .join("\n");

  const copy = async (what: "list" | "link") => {
    const text = what === "list" ? asText() : `${window.location.origin}${window.location.pathname}#/planner?p=${planToParam(plan.plan)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      window.prompt("Copy this:", text);
    }
  };

  const semester = data.catalog.meta.semester ?? "Semester";
  const fileBase = `timetable-${semester.replace(/\s+/g, "-").toLowerCase()}`;
  const exportItems = (): ExportItem[] =>
    items.map((it) => ({ code: it.code, name: it.course.name, color: it.color, sessions: sectionSessions(it.sec), instructors: it.sec.instructors, slot: slotLabel(it.sec.slots) }));
  const canShare = typeof navigator !== "undefined" && "share" in navigator && typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

  const saveIcs = () => {
    setErr(null);
    try {
      const text = buildIcs(exportItems(), first, last, `${semester} timetable`);
      download(new Blob([text], { type: "text/calendar;charset=utf-8" }), `${fileBase}.ics`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };
  const saveImage = async (share: boolean) => {
    setErr(null);
    setBusy(share ? "share" : "image");
    try {
      const blob = await timetablePng(exportItems(), `${semester} timetable`);
      const file = new File([blob], `${fileBase}.png`, { type: "image/png" });
      if (share && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: `${semester} timetable` });
      else download(blob, file.name);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const downloadCsv = () => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      ["Priority", "Code", "Name", "Credits", "Slot", "Division", "Professors"],
      ...items.map((it, i) => [String(i + 1), it.code, it.course.name, String(it.course.credits ?? ""), slotLabel(it.sec.slots), it.sec.division ?? "", it.sec.instructors.join("; ")]),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" }));
    a.download = `course-plan-${(data.catalog.meta.semester ?? "semester").replace(/\s+/g, "-").toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="planner">
      <section className="planner__list">
        {shared && shared.length > 0 && (
          <div className="notice">
            <p>This link carries a plan with {shared.length} courses.</p>
            <div className="notice__actions">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  plan.replace(shared);
                  go({ tab: "planner" });
                }}
              >
                Load it (replaces your plan)
              </button>
              <button type="button" className="btn btn--quiet" onClick={() => go({ tab: "planner" })}>
                Keep mine
              </button>
            </div>
          </div>
        )}

        <div className="adder">
          <input className="search" type="search" placeholder="Add a course: type a code, name or professor" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Add a course" />
          {suggestions.length > 0 && (
            <ul className="suggest">
              {suggestions.map(({ course, clashes }) => (
                <li key={course.code}>
                  <button type="button" onClick={() => plan.add(course.code, Math.max(0, course.sections.findIndex((s) => items.every((it) => !sectionsClash(s, it.sec)))))}>
                    <b>{course.code}</b>
                    <span>{course.name}</span>
                    <small className={clashes ? "warn" : ""}>{clashes ? "clashes" : `slot ${slotLabel([...new Set(course.sections.flatMap((s) => s.slots))])}`}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <CorePicker data={data} plan={plan} profile={profile} onDetails={onDetails} />

        <div className="totals">
          <span>
            <b>{credits}</b> credits{unknownCredits ? ` (${unknownCredits} without credit data)` : ""}
          </span>
          <span>
            <b>{items.length}</b> course{items.length === 1 ? "" : "s"}
          </span>
          <span className={clashWith.size ? "warn" : ""}>
            <b>{clashWith.size ? clashWith.size : "No"}</b> {clashWith.size === 1 ? "course clashes" : clashWith.size ? "courses clash" : "clashes"}
          </span>
        </div>

        {items.length === 0 ? (
          <p className="empty">Your plan is empty. Add courses above, use the + on the Courses tab, or click a free slot in the week to see what runs then.</p>
        ) : (
          <ol className="plan">
            {items.map((it, i) => {
              const offs = (data.offeringsByCode.get(it.code) ?? []).filter((o) => !o.small);
              const counts = mergeCounts(offs.map((o) => o.counts));
              const clash = clashWith.get(it.code);
              return (
                <li key={it.code} className="plan__item" style={{ ["--c" as string]: it.color }}>
                  <span className="plan__n">{i + 1}</span>
                  <div className="plan__body">
                    <div className="plan__top">
                      <a href={href({ tab: "courses", code: it.code })}>
                        <b>{it.code}</b> {it.course.name}
                      </a>
                      <span className="plan__cr">{it.course.credits ? `${it.course.credits} cr` : ""}</span>
                    </div>
                    <RolePick code={it.code} role={it.role ?? "must"} onChange={(r) => plan.setRole(it.code, r)} />
                    <dl className="plan__facts">
                      <dt>Slot</dt>
                      <dd>{slotLabel(it.sec.slots)}</dd>
                      <dt>Professor</dt>
                      <dd>
                        {it.sec.instructors.length
                          ? it.sec.instructors.map((n, k) => (
                              <span key={n}>
                                {k > 0 && ", "}
                                <a href={href({ tab: "professors", prof: profKey(n) })}>{n}</a>
                              </span>
                            ))
                          : "Not listed"}
                      </dd>
                    </dl>
                    {it.course.sections.length > 1 && (
                      <select value={it.section} onChange={(e) => plan.setSection(it.code, Number(e.target.value))} aria-label={`Section for ${it.code}`}>
                        {it.course.sections.map((_, k) => (
                          <option key={k} value={k}>
                            {sectionName(it.course, k)}
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="plan__grade">
                      <GradeStrip counts={counts} />
                      <span>{offs.length ? `${fmtMean(meanGrade(counts))} mean, ${fmtPct(failRate(counts))} fail over ${offs.length} sem` : ""}</span>
                    </div>
                    {clash && <p className="warn">Clashes with {clash.join(", ")}</p>}
                  </div>
                  <div className="plan__ctl">
                    <button type="button" onClick={() => plan.move(it.code, -1)} disabled={i === 0} aria-label={`Move ${it.code} up`}>
                      ↑
                    </button>
                    <button type="button" onClick={() => plan.move(it.code, 1)} disabled={i === items.length - 1} aria-label={`Move ${it.code} down`}>
                      ↓
                    </button>
                    <button type="button" onClick={() => plan.remove(it.code)} aria-label={`Remove ${it.code}`}>
                      ✕
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {missing.length > 0 && (
          <p className="muted">
            Not running this semester: {missing.map((m) => m.code).join(", ")}.{" "}
            <button type="button" className="link" onClick={() => missing.forEach((m) => plan.remove(m.code))}>
              Remove them
            </button>
          </p>
        )}

        {items.length > 0 && (
          <div className="actions">
            <button type="button" className="btn" onClick={() => copy("list")}>
              {copied === "list" ? "Copied" : "Copy list for ASC"}
            </button>
            <button type="button" className="btn btn--quiet" onClick={downloadCsv}>
              Download CSV
            </button>
            <button type="button" className="btn btn--quiet" onClick={() => copy("link")}>
              {copied === "link" ? "Link copied" : "Copy share link"}
            </button>
            <button type="button" className="link" onClick={() => plan.replace([])}>
              Clear plan
            </button>
          </div>
        )}
        <p className="fine">The list is in your priority order. Reorder with the arrows before you enter courses on ASC.</p>

        <MinorProgressSummary data={data} plan={plan} profile={profile} />

        <Builder data={data} plan={plan} />

        {items.length > 0 && (
          <div className="export">
            <h3>Take it with you</h3>
            <div className="export__dates">
              <label className="field">
                <span>First day of classes</span>
                <input type="date" value={first} onChange={(e) => setFirst(e.target.value)} />
              </label>
              <label className="field">
                <span>Last day of classes</span>
                <input type="date" value={last} onChange={(e) => setLast(e.target.value)} />
              </label>
            </div>
            <div className="actions">
              <button type="button" className="btn" onClick={saveIcs}>
                Add to calendar (.ics)
              </button>
              <button type="button" className="btn btn--quiet" onClick={() => saveImage(false)} disabled={!!busy}>
                {busy === "image" ? "Drawing…" : "Save timetable image"}
              </button>
              {canShare && (
                <button type="button" className="btn btn--quiet" onClick={() => saveImage(true)} disabled={!!busy}>
                  {busy === "share" ? "Drawing…" : "Share image"}
                </button>
              )}
            </div>
            {err && <p className="warn">{err}</p>}
            <p className="fine">Weekly events in India time, with venue and professors. Check the dates against the academic calendar; holidays are not taken out.</p>
          </div>
        )}
      </section>

      <section className="planner__week" aria-label="Week timetable">
        <WeekGrid blocks={blocks} onSlot={(slot) => go({ tab: "courses", slot })} />
        <p className="fine">Times come from ASC&apos;s timetable entries. The narrow lane on the right of each day holds the lab slots (L1–L6, LX), which overlap lecture slots. Click an empty slot to list the courses that run in it.</p>
      </section>
    </div>
  );
}
