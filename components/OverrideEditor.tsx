"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Data } from "@/lib/data";
import {
  OV_LIMITS,
  OV_TYPES,
  ascOf,
  normCode,
  normTime,
  ovOf,
  ovSectionFrom,
  sectionsSig,
  validCode,
  type OvCourse,
  type OvSection,
  type OvData,
  type Overrides,
} from "@/lib/overrides";
import { DAYS, SLOTS, fmtTime } from "@/lib/slots";

/** What the editor was opened for. `prefill` seeds a new course (for example a tutorial of an ASC course). */
export type EditorTarget = { mode: "edit"; code: string } | { mode: "add"; prefill?: Partial<FormState> } | null;

type FMeeting = { day: string; start: string; end: string; slot: string; venue: string };
type FSection = { division: string; instructors: string; limit: string; venue: string; meetings: FMeeting[] };
export type FormState = { code: string; name: string; credits: string; dept: string; type: string; note: string; sections: FSection[] };

const blankSection = (): FSection => ({ division: "", instructors: "", limit: "", venue: "", meetings: [] });
const toF = (s: OvSection): FSection => ({
  division: s.division ?? "",
  instructors: s.instructors.join(", "),
  limit: s.limit == null ? "" : String(s.limit),
  venue: s.venue ?? "",
  meetings: s.meetings.map((m) => ({ day: m.day, start: m.start, end: m.end, slot: m.slot ?? "", venue: m.venue ?? "" })),
});
const toO = (s: FSection): OvSection => ({
  ...(s.division.trim() ? { division: s.division.trim() } : {}),
  instructors: s.instructors.split(/[,;]/).map((x) => x.trim()).filter(Boolean),
  limit: s.limit.trim() === "" ? null : Number(s.limit),
  ...(s.venue.trim() ? { venue: s.venue.trim() } : {}),
  meetings: s.meetings.map((m) => ({ day: m.day, start: normTime(m.start) ?? m.start, end: normTime(m.end) ?? m.end, ...(m.slot ? { slot: m.slot } : {}), ...(m.venue.trim() ? { venue: m.venue.trim() } : {}) })),
});

const SLOT_GROUPS = [
  { label: "Lecture slots", codes: Object.values(SLOTS).filter((s) => s.kind === "lecture").map((s) => s.code) },
  { label: "Extra slots", codes: Object.values(SLOTS).filter((s) => s.kind === "extra").map((s) => s.code) },
  { label: "Lab slots", codes: Object.values(SLOTS).filter((s) => s.kind === "lab").map((s) => s.code) },
];

function problems(f: FormState, isAdd: boolean, isNewAdd: boolean, ascHas: (c: string) => boolean): string[] {
  const out: string[] = [];
  const code = normCode(f.code);
  if (isAdd) {
    if (!validCode(code)) out.push("Enter a course code, for example XX 101 or CS 213 T.");
    else if (isNewAdd && ascHas(code)) out.push(`${code} is already an ASC course. Close this and use Edit on it instead.`);
  }
  if (isAdd && !f.name.trim()) out.push("Give the course a name.");
  if (f.credits.trim() !== "" && !(Number(f.credits) >= 0 && Number(f.credits) <= 40)) out.push("Credits must be a number from 0 to 40.");
  if (isAdd && f.sections.length === 0) out.push("Add at least one section with a time.");
  f.sections.forEach((s, i) => {
    const tag = f.sections.length > 1 ? `Section ${i + 1}: ` : "";
    if (s.limit.trim() !== "" && !(Number.isInteger(Number(s.limit)) && Number(s.limit) >= 0)) out.push(`${tag}registration limit must be a whole number.`);
    if (isAdd && s.meetings.length === 0) out.push(`${tag}add at least one meeting time (pick a slot or add a time by hand).`);
    s.meetings.forEach((m, k) => {
      const a = normTime(m.start);
      const b = normTime(m.end);
      if (!a || !b) out.push(`${tag}meeting ${k + 1} needs times like 9:30 and 10:25.`);
      else {
        const [ah, am] = a.split(":").map(Number);
        const [bh, bm] = b.split(":").map(Number);
        if (ah * 60 + am >= bh * 60 + bm) out.push(`${tag}meeting ${k + 1} must end after it starts.`);
      }
    });
  });
  return out;
}

export function OverrideEditor({ data, overrides, target, onClose, onSaved, onRemoved, onTutorial }: {
  data: Data;
  overrides: Overrides;
  target: EditorTarget;
  onClose: () => void;
  onSaved?: (code: string, isNew: boolean) => void;
  onRemoved?: (code: string, deleted: boolean) => void;
  onTutorial?: (prefill: Partial<FormState>) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [f, setF] = useState<FormState | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [tried, setTried] = useState(false);
  const switching = useRef(false); // closing this dialog only to open it again for a tutorial

  const asc = target?.mode === "edit" ? ascOf(data, target.code) : undefined;
  const existing = target?.mode === "edit" ? ovOf(data, target.code) : undefined;
  const editingAdded = target?.mode === "edit" && !asc; // one of the student's own courses

  // fill the form each time the dialog opens
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!target) {
      if (d.open) d.close();
      return;
    }
    setTried(false);
    setConfirm(false);
    if (target.mode === "edit") {
      const shown = data.byCode.get(target.code);
      if (!shown) return;
      const base = existing?.sections ?? asc?.sections.map(ovSectionFrom) ?? shown.sections.map(ovSectionFrom);
      setF({
        code: shown.code,
        name: shown.name,
        credits: shown.credits == null ? "" : String(shown.credits),
        dept: shown.dept,
        type: shown.type ?? "",
        note: shown.myNote ?? "",
        sections: base.map(toF),
      });
    } else {
      setF({ code: "", name: "", credits: "", dept: "", type: "Tutorial", note: "", sections: [blankSection()], ...target.prefill });
    }
    if (!d.open) d.showModal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const isAdd = target?.mode === "add" || editingAdded;
  const errs = useMemo(() => (f ? problems(f, isAdd, target?.mode === "add", (c) => !!ascOf(data, c)) : []), [f, isAdd, target, data]);
  const depts = useMemo(() => [...new Set([...data.depts, "My additions"])].sort(), [data.depts]);
  const closed = () => {
    if (switching.current) {
      switching.current = false;
      return;
    }
    onClose();
  };
  if (!f) return <dialog ref={ref} className="drawer drawer--wide" onClose={closed} />;

  const set = (p: Partial<FormState>) => setF((x) => (x ? { ...x, ...p } : x));
  const setSec = (i: number, p: Partial<FSection>) => set({ sections: f.sections.map((s, k) => (k === i ? { ...s, ...p } : s)) });
  const setMeet = (i: number, j: number, p: Partial<FMeeting>) => setSec(i, { meetings: f.sections[i].meetings.map((m, k) => (k === j ? { ...m, ...p } : m)) });
  const addSlot = (i: number, code: string) => {
    const def = SLOTS[code];
    if (!def) return;
    const have = new Set(f.sections[i].meetings.map((m) => `${m.slot}|${m.day}|${m.start}`));
    const add = def.sessions
      .map((s) => ({ day: DAYS[s.day] as string, start: fmtTime(s.start), end: fmtTime(s.end), slot: code, venue: "" }))
      .filter((m) => !have.has(`${m.slot}|${m.day}|${m.start}`));
    setSec(i, { meetings: [...f.sections[i].meetings, ...add] });
  };

  const save = () => {
    setTried(true);
    if (errs.length || !target) return;
    const code = target.mode === "edit" ? target.code : normCode(f.code);
    const secs = f.sections.map(toO);
    // an edit that leaves the schedule as ASC has it keeps following ASC
    const same = asc ? JSON.stringify(secs) === JSON.stringify(asc.sections.map(ovSectionFrom)) : false;
    const credits = f.credits.trim() === "" ? (isAdd ? null : undefined) : Number(f.credits);
    const entry: OvCourse = {
      code,
      kind: asc ? "edit" : "add",
      ...(f.name.trim() && f.name.trim() !== asc?.name ? { name: f.name.trim() } : {}),
      ...(credits !== undefined && credits !== asc?.credits ? { credits } : {}),
      ...(f.dept.trim() && f.dept.trim() !== asc?.dept ? { dept: f.dept.trim() } : {}),
      ...(f.type && f.type !== asc?.type ? { type: f.type } : {}),
      ...(f.note.trim() ? { note: f.note.trim() } : {}),
      sections: same ? null : secs,
      ...(asc ? { baseSig: sectionsSig(asc.sections) } : {}),
      updated: new Date().toISOString(),
    };
    // nothing actually changed from ASC: drop the override rather than keep an empty one
    if (asc && entry.sections === null && !entry.name && entry.credits === undefined && !entry.dept && !entry.type && !entry.note) {
      overrides.remove(code);
      onRemoved?.(code, false);
    } else {
      overrides.save(entry);
      onSaved?.(code, target.mode === "add");
    }
    ref.current?.close();
  };

  const title = target?.mode === "add" ? "Add a course or tutorial" : `Edit ${f.code}`;

  return (
    <dialog ref={ref} className="drawer drawer--wide" onClose={closed} onCancel={closed} aria-labelledby="ov-title">
      <form
        method="dialog"
        className="drawer__inner ov"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <header className="drawer__head">
          <h2 id="ov-title">{title}</h2>
          <button type="button" className="link" onClick={() => ref.current?.close()}>
            Cancel
          </button>
        </header>
        <p className="drawer__note">
          {asc
            ? "What you enter here replaces what ASC lists, on this device only. Anything you leave as it is keeps following ASC."
            : "Your own entry: saved on this device only and marked as yours everywhere. It isn't checked against ASC, so eligibility is never confirmed for it."}
        </p>
        {existing && asc && "ovInfo" in data && (data as OvData).ovInfo.stale.includes(f.code) && (
          <p className="warnbox">ASC changed this course&apos;s schedule after you edited it. Check the values below against ASC, then save again to clear this warning.</p>
        )}

        <div className="ov__pair">
          <label className="field">
            <span>Course code</span>
            <input value={f.code} onChange={(e) => set({ code: e.target.value })} disabled={target?.mode === "edit"} placeholder="XX 101" maxLength={20} autoCapitalize="characters" />
          </label>
          <label className="field">
            <span>Credits</span>
            <input value={f.credits} onChange={(e) => set({ credits: e.target.value })} inputMode="decimal" placeholder={asc ? "as ASC" : "0"} />
          </label>
        </div>
        <label className="field">
          <span>Name</span>
          <input value={f.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} />
        </label>
        <div className="ov__pair">
          <label className="field">
            <span>Department</span>
            <select value={f.dept || ""} onChange={(e) => set({ dept: e.target.value })}>
              {!f.dept && <option value="">My additions</option>}
              {depts.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Kind</span>
            <select value={f.type} onChange={(e) => set({ type: e.target.value })}>
              {!f.type && <option value="">As ASC</option>}
              {OV_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          <span>Your remark</span>
          <textarea rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} maxLength={600} placeholder="For example: venue changed by the professor on 2 Jan; tutorial is optional" />
        </label>

        {f.sections.map((s, i) => (
          <fieldset key={i} className="ov__sec">
            <legend>{f.sections.length > 1 ? `Section ${i + 1}` : "Schedule"}</legend>
            <div className="ov__pair">
              <label className="field">
                <span>Division or batch</span>
                <input value={s.division} onChange={(e) => setSec(i, { division: e.target.value })} placeholder="S1, T2 …" maxLength={20} />
              </label>
              <label className="field">
                <span>Registration limit</span>
                <input value={s.limit} onChange={(e) => setSec(i, { limit: e.target.value })} inputMode="numeric" placeholder="none" />
              </label>
            </div>
            <label className="field">
              <span>Professors (separate with commas)</span>
              <input value={s.instructors} onChange={(e) => setSec(i, { instructors: e.target.value })} />
            </label>
            <label className="field">
              <span>Venue (fills every meeting below; change one below if it differs)</span>
              <input value={s.venue} onChange={(e) => setSec(i, { venue: e.target.value, meetings: s.meetings.map((m) => ({ ...m, venue: e.target.value })) })} placeholder="LT 101" maxLength={60} />
            </label>

            <div className="ov__meets">
              {s.meetings.map((m, j) => (
                <div key={j} className="ov__meet">
                  <select aria-label={`Day of meeting ${j + 1}`} value={m.day} onChange={(e) => setMeet(i, j, { day: e.target.value })}>
                    {DAYS.map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                  <input aria-label={`Start of meeting ${j + 1}`} value={m.start} onChange={(e) => setMeet(i, j, { start: e.target.value })} inputMode="numeric" placeholder="9:30" size={5} />
                  <span aria-hidden>to</span>
                  <input aria-label={`End of meeting ${j + 1}`} value={m.end} onChange={(e) => setMeet(i, j, { end: e.target.value })} inputMode="numeric" placeholder="10:25" size={5} />
                  <input aria-label={`Venue of meeting ${j + 1}`} value={m.venue} onChange={(e) => setMeet(i, j, { venue: e.target.value })} placeholder={s.venue || "venue"} maxLength={60} />
                  <button type="button" className="ov__x" aria-label={`Remove meeting ${j + 1}`} onClick={() => setSec(i, { meetings: s.meetings.filter((_, k) => k !== j) })}>
                    ✕
                  </button>
                </div>
              ))}
              {s.meetings.length === 0 && <p className="fine">No meeting times yet.</p>}
            </div>
            <div className="ov__add">
              <select
                aria-label="Add the times of an institute slot"
                value=""
                onChange={(e) => {
                  if (e.target.value) addSlot(i, e.target.value);
                }}
              >
                <option value="">Add an institute slot…</option>
                {SLOT_GROUPS.map((g) => (
                  <optgroup key={g.label} label={g.label}>
                    {g.codes.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button
                type="button"
                className="btn btn--quiet btn--small"
                disabled={s.meetings.length >= OV_LIMITS.meetings}
                onClick={() => setSec(i, { meetings: [...s.meetings, { day: "Mon", start: "9:30", end: "10:25", slot: "", venue: "" }] })}
              >
                Add a time by hand
              </button>
              {f.sections.length > 1 && (
                <button type="button" className="link" onClick={() => set({ sections: f.sections.filter((_, k) => k !== i) })}>
                  Remove this section
                </button>
              )}
            </div>
          </fieldset>
        ))}
        <div>
          <button type="button" className="btn btn--quiet btn--small" disabled={f.sections.length >= OV_LIMITS.sections} onClick={() => set({ sections: [...f.sections, blankSection()] })}>
            Add another section
          </button>
          <p className="fine">Sections are alternatives: you take one of them. Put a tutorial that goes with the course in the same section as another meeting time.</p>
        </div>

        {tried && errs.length > 0 && (
          <ul className="warnbox" role="alert">
            {errs.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}

        <div className="actions">
          <button type="submit" className="btn">
            Save
          </button>
          {asc && onTutorial && (
            <button
              type="button"
              className="btn btn--quiet"
              onClick={() => {
                const prefill: Partial<FormState> = { code: `${asc.code} T`, name: `${asc.name} (tutorial)`, credits: "0", dept: asc.dept, type: "Tutorial", sections: [blankSection()] };
                switching.current = true;
                ref.current?.close();
                onTutorial(prefill);
              }}
            >
              Add a tutorial for this course
            </button>
          )}
        </div>
        {(existing || editingAdded) && (
          <div className="ov__danger">
            {!confirm ? (
              <button type="button" className="link" onClick={() => setConfirm(true)}>
                {asc ? "Discard my edits and go back to ASC" : "Delete this course"}
              </button>
            ) : (
              <>
                <span>{asc ? "Go back to ASC's version of this course?" : "Delete this course and take it out of your plan?"}</span>{" "}
                <button
                  type="button"
                  className="btn btn--small"
                  onClick={() => {
                    overrides.remove(f.code);
                    onRemoved?.(f.code, !asc);
                    ref.current?.close();
                  }}
                >
                  {asc ? "Yes, use ASC's" : "Yes, delete"}
                </button>{" "}
                <button type="button" className="link" onClick={() => setConfirm(false)}>
                  No
                </button>
              </>
            )}
          </div>
        )}
      </form>
    </dialog>
  );
}
