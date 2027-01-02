"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Data } from "@/lib/data";
import { allInstructors, profKey } from "@/lib/data";
import { buildIcs, download, timetablePng, type ExportItem } from "@/lib/export";
import { ascOf, type OvData, type Overrides } from "@/lib/overrides";
import { failRate, fmtMean, fmtPct, meanGrade, mergeCounts } from "@/lib/grades";
import { planFromHash, planToParam, type usePlan } from "@/lib/plan";
import type { useProfile } from "@/lib/profile";
import { go, href } from "@/lib/route";
import { overlaps, sectionSessions, sectionSlotText, sectionsClash, slotLabel } from "@/lib/slots";
import { Builder, CorePicker, RolePick } from "./Builder";
import { sectionName } from "./CourseDetail";
import { MinorProgressSummary } from "./MinorsView";
import { OverrideEditor, type EditorTarget } from "./OverrideEditor";
import { GradeStrip } from "./GradeStrip";
import { WeekGrid, type Block } from "./WeekGrid";

type Plan = ReturnType<typeof usePlan>;

/** Every venue a section meets in, for display. */
const venuesOf = (sec: { venue?: string; slots: string[]; meetings?: { day: string; slot: string; start: string; end: string; venue?: string }[] }) =>
  [...new Set([...sectionSessions(sec).map((x) => x.venue), sec.venue].filter((v): v is string => !!v))];

/** The student's manual edits, with a way to review, back up and restore them. */
function MyEdits({ data, overrides, plan, onEdit }: { data: Data; overrides: Overrides; plan: Plan; onEdit: (code: string) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const info = (data as Partial<OvData>).ovInfo;
  const codes = Object.keys(overrides.store).sort();
  if (!codes.length && !msg) return null;
  const doImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const n = overrides.importJson(await f.text());
      setMsg(n ? `Loaded ${n} manual edit${n === 1 ? "" : "s"} from the file.` : "That file has no manual edits in it.");
    } catch {
      setMsg("That file couldn't be read. Use a file saved from this page.");
    }
    if (file.current) file.current.value = "";
  };
  return (
    <section className="myedits" aria-label="Your manual edits">
      <h3>Your manual edits ({codes.length})</h3>
      <p className="fine">Saved on this device only. They win over ASC&apos;s data here, and nowhere else: always confirm on ASC.</p>
      <ul>
        {codes.map((code) => {
          const ov = overrides.store[code];
          const c = data.byCode.get(code);
          const flags = [info?.orphans.includes(code) && "ASC no longer lists this course", info?.stale.includes(code) && "ASC changed it since you edited", info?.conflicts.includes(code) && "ASC now lists this code"].filter(Boolean);
          return (
            <li key={code}>
              <span>
                <b>{code}</b> {c?.name ?? ov.name ?? ""}
                <span className="tag">{ov.kind === "add" && !ascOf(data, code) ? "Added" : "Edited"}</span>
                {flags.length > 0 && <small className="warn"> {flags.join("; ")}</small>}
              </span>
              <span className="myedits__btns">
                {c && (
                  <button type="button" className="link" onClick={() => onEdit(code)}>
                    Edit
                  </button>
                )}
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    if (!ascOf(data, code)) plan.remove(code); // a course you made up leaves the plan with it
                    overrides.remove(code);
                  }}
                >
                  {ov.kind === "add" && !ascOf(data, code) ? "Delete" : "Reset to ASC"}
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="actions">
        <button type="button" className="btn btn--quiet btn--small" disabled={!codes.length} onClick={() => download(new Blob([overrides.exportJson()], { type: "application/json" }), "my-course-edits.json")}>
          Save edits to a file
        </button>
        <button type="button" className="btn btn--quiet btn--small" onClick={() => file.current?.click()}>
          Load edits from a file
        </button>
        <input ref={file} type="file" accept="application/json,.json" className="sr" tabIndex={-1} aria-hidden onChange={(e) => doImport(e.target.files?.[0])} />
        {codes.length > 0 && (
          <button
            type="button"
            className="link"
            onClick={() => {
              if (window.confirm(`Remove all ${codes.length} manual edits? ASC's details come back, and courses you added by hand leave your plan.`)) {
                codes.filter((c) => !ascOf(data, c)).forEach((c) => plan.remove(c));
                overrides.clear();
              }
            }}
          >
            Remove all
          </button>
        )}
      </div>
      {msg && (
        <p className="fine" role="status">
          {msg}
        </p>
      )}
    </section>
  );
}

const COLORS = ["#2E6FBF", "#1F8A70", "#8A5CC2", "#B9741A", "#B84A7A", "#3B7F9E", "#6E7F2A", "#8C5A3C", "#5A6FD6", "#A14F3B"];

export function PlannerView({ data, plan, profile, overrides, hash, onDetails }: { data: Data; plan: Plan; profile: ReturnType<typeof useProfile>; overrides: Overrides; hash: string; onDetails: () => void }) {
  const [q, setQ] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [first, setFirst] = useState("2027-01-04");
  const [last, setLast] = useState("2027-04-30");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [target, setTarget] = useState<EditorTarget>(null);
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

  // links carry only ASC courses: manual edits and additions stay on this device
  const shareable = useMemo(() => plan.plan.filter((p) => data.byCode.get(p.code)?.local !== "added"), [plan.plan, data]);
  const asText = () =>
    items
      .map((it, i) => {
        const v = venuesOf(it.sec).join(", ");
        return `${i + 1}. ${it.code}  ${it.course.name}  [slot ${sectionSlotText(it.sec)}]  ${it.sec.instructors.join(", ")}${it.sec.division ? "  (" + it.sec.division + ")" : ""}${v ? "  @ " + v : ""}${it.course.local ? "  [manual: " + (it.course.local === "added" ? "added by me" : "edited by me") + "]" : ""}${it.course.myNote ? "  // " + it.course.myNote : ""}`;
      })
      .join("\n");

  const copy = async (what: "list" | "link") => {
    const text = what === "list" ? asText() : `${window.location.origin}${window.location.pathname}#/planner?p=${planToParam(shareable)}`;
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
    items.map((it) => ({ code: it.code, name: it.course.name, color: it.color, sessions: sectionSessions(it.sec), instructors: it.sec.instructors, slot: sectionSlotText(it.sec), ...(it.course.myNote ? { note: it.course.myNote } : {}), ...(it.course.local ? { manual: true } : {}) }));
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
    // a leading = + - @ would run as a formula when the file is opened in a spreadsheet
    const esc = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
    const rows = [
      ["Priority", "Code", "Name", "Credits", "Slot", "Division", "Professors", "Venue", "Manual edit", "Remark"],
      ...items.map((it, i) => [String(i + 1), it.code, it.course.name, String(it.course.credits ?? ""), sectionSlotText(it.sec), it.sec.division ?? "", it.sec.instructors.join("; "), venuesOf(it.sec).join("; "), it.course.local ?? "", it.course.myNote ?? ""]),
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

        <div className="ovbar">
          <button type="button" className="btn btn--quiet btn--small" onClick={() => setTarget({ mode: "add" })}>
            Add a course or tutorial by hand
          </button>
          <span className="fine">Or press Edit on any course below to change its slot, venue or professors.</span>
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
                      {it.course.local && <span className="tag tag--mine">{it.course.local === "added" ? "Added by you" : "Edited by you"}</span>}
                      <span className="plan__cr">{it.course.credits ? `${it.course.credits} cr` : ""}</span>
                    </div>
                    <RolePick code={it.code} role={it.role ?? "must"} onChange={(r) => plan.setRole(it.code, r)} />
                    <dl className="plan__facts">
                      <dt>Slot</dt>
                      <dd>{sectionSlotText(it.sec)}</dd>
                      <dt>Professor</dt>
                      <dd>
                        {it.sec.instructors.length
                          ? it.sec.instructors.map((n, k) => (
                              <span key={n}>
                                {k > 0 && ", "}
                                {data.profByKey.has(profKey(n)) ? <a href={href({ tab: "professors", prof: profKey(n) })}>{n}</a> : n}
                              </span>
                            ))
                          : "Not listed"}
                      </dd>
                      {venuesOf(it.sec).length > 0 && (
                        <>
                          <dt>Venue</dt>
                          <dd>{venuesOf(it.sec).join(", ")}</dd>
                        </>
                      )}
                      {it.course.myNote && (
                        <>
                          <dt>Remark</dt>
                          <dd className="plan__note">{it.course.myNote}</dd>
                        </>
                      )}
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
                    <button type="button" className="plan__edit" onClick={() => setTarget({ mode: "edit", code: it.code })} aria-label={`Edit ${it.code}`} title="Edit slot, venue, professors, remark">
                      Edit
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
            Not in this semester&apos;s data: {missing.map((m) => m.code).join(", ")}.{" "}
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
        {shareable.length < plan.plan.length && <p className="fine">The share link leaves out courses you added by hand, and it never carries your edits: the person who opens it sees ASC&apos;s details.</p>}

        <MyEdits data={data} overrides={overrides} plan={plan} onEdit={(code) => setTarget({ mode: "edit", code })} />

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

      <OverrideEditor
        data={data}
        overrides={overrides}
        target={target}
        onClose={() => setTarget(null)}
        onSaved={(code, isNew) => {
          if (isNew) plan.add(code, 0);
        }}
        onRemoved={(code, deleted) => {
          if (deleted) plan.remove(code);
        }}
        onTutorial={(prefill) => setTarget({ mode: "add", prefill })}
      />

      <section className="planner__week" aria-label="Week timetable">
        <WeekGrid blocks={blocks} onSlot={(slot) => go({ tab: "courses", slot })} />
        <p className="fine">Times come from ASC&apos;s timetable entries. The narrow lane on the right of each day holds the lab slots (L1–L6, LX), which overlap lecture slots. Click an empty slot to list the courses that run in it.</p>
      </section>
    </div>
  );
}
