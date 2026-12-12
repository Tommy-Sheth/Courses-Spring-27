"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Data } from "@/lib/data";
import { prefixOf } from "@/lib/data";
import { codesIn, type useProfile } from "@/lib/profile";

type ProfileApi = ReturnType<typeof useProfile>;

const YEAR = new Date().getFullYear();
const BATCHES = Array.from({ length: 10 }, (_, i) => String(YEAR - i));

/**
 * "My details": what the eligibility checks need. Only course codes are kept from anything pasted,
 * and everything stays in this browser's storage.
 */
export function ProfileDrawer({ data, profile, open, onClose }: { data: Data; profile: ProfileApi; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const p = profile.profile;
  const [text, setText] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setText(p.done.join(", "));
      d.showModal();
    }
    if (!open && d.open) d.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const known = useMemo(() => {
    const s = new Set<string>();
    for (const c of data.courses) s.add(prefixOf(c.code));
    for (const o of data.grades.offerings) s.add(prefixOf(o.code));
    return s;
  }, [data]);
  const pick = (t: string) => codesIn(t).filter((c) => known.has(prefixOf(c)));

  const standings = useMemo(() => {
    const s = new Set<number>([1, 2, 3, 4, 5]);
    for (const g of data.prereg?.groups ?? []) for (const c of g.courses) for (const r of c.rules ?? []) r.standing.forEach((x) => s.add(x));
    return [...s].sort((a, b) => a - b);
  }, [data]);

  return (
    <dialog ref={ref} className="drawer" onClose={onClose} onCancel={onClose} aria-labelledby="drawer-title">
      <form method="dialog" className="drawer__inner">
        <header className="drawer__head">
          <h2 id="drawer-title">My details</h2>
          <button type="submit" className="link">
            Done
          </button>
        </header>
        <p className="drawer__note">
          Used only to check which courses are open to you. Saved in this browser alone: never put in a link, never sent anywhere (this site has no server). Leave out anything you
          don&apos;t want to use.
        </p>

        <label className="field">
          <span>Programme</span>
          <select value={p.program} onChange={(e) => profile.update({ program: e.target.value })}>
            <option value="">Not set</option>
            {data.programs.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Department</span>
          <select value={p.dept} onChange={(e) => profile.update({ dept: e.target.value })}>
            <option value="">Not set</option>
            {data.profileDepts.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <div className="drawer__pair">
          <label className="field">
            <span>Batch (year you joined)</span>
            <select value={p.batch} onChange={(e) => profile.update({ batch: e.target.value })}>
              <option value="">Not set</option>
              {BATCHES.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Academic standing</span>
            <select value={p.standing} onChange={(e) => profile.update({ standing: e.target.value })}>
              <option value="">Not set</option>
              {standings.map((x) => (
                <option key={x} value={String(x)}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>CPI</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={10}
              step={0.01}
              value={p.cpi}
              placeholder="Not set"
              onChange={(e) => profile.update({ cpi: e.target.value === "" ? "" : String(Math.max(0, Math.min(10, Number(e.target.value)))) })}
            />
          </label>
        </div>
        <p className="fine">Academic standing and CPI are only used by the HASMED and Minor rules. Use the values ASC shows you.</p>

        <label className="field">
          <span>Courses you have passed ({p.done.length})</span>
          <textarea
            rows={4}
            value={text}
            placeholder="CS 101, MA 105, PH 107 …"
            onChange={(e) => {
              setText(e.target.value);
              profile.update({ done: pick(e.target.value) });
            }}
            onBlur={() => setText(p.done.join(", "))}
          />
        </label>
        <p className="fine">You can paste a whole page of results: only course codes are kept, everything else is thrown away straight away.</p>

        <div className="actions">
          <button type="submit" className="btn">
            Done
          </button>
          <button
            type="button"
            className="btn btn--quiet"
            onClick={() => {
              profile.clear();
              setText("");
            }}
          >
            Clear my details
          </button>
        </div>
      </form>
    </dialog>
  );
}
