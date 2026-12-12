"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";

/** A compact multi-select: a button that opens a searchable checkbox list. */
export function MultiPick({
  label,
  allLabel,
  options,
  value,
  onChange,
  counts,
  summary,
  tone,
}: {
  label: string;
  allLabel: string;
  options: string[];
  value: string[];
  onChange: (v: string[]) => void;
  counts?: Map<string, number>;
  summary?: (v: string[]) => string;
  tone?: "hide";
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (e.stopPropagation(), setOpen(false));
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc, true);
    };
  }, [open]);

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? options.filter((o) => o.toLowerCase().includes(n)) : options;
  }, [q, options]);

  const text = summary ? summary(value) : value.length === 0 ? allLabel : value.length === 1 ? value[0] : `${value.length} ${label.toLowerCase()}`;
  const toggle = (o: string) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);

  return (
    <div className="pick" ref={box}>
      <button type="button" className={`pick__btn ${value.length ? (tone === "hide" ? "pick__btn--hide" : "pick__btn--on") : ""}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen((x) => !x)} aria-label={`${label}: ${text}`}>
        <span>{text}</span>
        <span aria-hidden>▾</span>
      </button>
      {open && (
        <div className="pick__pop" id={id} role="group" aria-label={label}>
          <input className="search pick__search" type="search" placeholder={`Find ${label.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          <div className="pick__bar">
            <span>{value.length ? `${value.length} ${tone === "hide" ? "hidden" : "chosen"}` : tone === "hide" ? "None hidden" : "None chosen: showing all"}</span>
            {value.length > 0 && (
              <button type="button" className="link" onClick={() => onChange([])}>
                Clear
              </button>
            )}
          </div>
          <ul className="pick__list">
            {shown.map((o) => (
              <li key={o}>
                <label>
                  <input type="checkbox" checked={value.includes(o)} onChange={() => toggle(o)} />
                  <span>{o}</span>
                  {counts && <small>{counts.get(o) ?? 0}</small>}
                </label>
              </li>
            ))}
            {shown.length === 0 && <li className="muted pick__none">Nothing matches.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
