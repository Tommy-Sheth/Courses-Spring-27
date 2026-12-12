"use client";
import { STATUS_TEXT, type Status, type Verdict } from "@/lib/profile";

const ICON: Record<Status, string> = { yes: "✓", no: "✕", unknown: "?" };
const SHORT: Record<Status, string> = { yes: "Open to you", no: "Not open", unknown: "Check" };

export function EligBadge({ v, full = false }: { v: Verdict; full?: boolean }) {
  const why = v.checks.map((c) => `${c.label}: ${c.detail}`).join("\n");
  return (
    <span className={`elig elig--${v.status} ${full ? "" : "elig--short"}`} title={why}>
      <span aria-hidden>{ICON[v.status]}</span> <span className="elig__t">{full ? STATUS_TEXT[v.status] : SHORT[v.status]}</span>
    </span>
  );
}

/** The verdict with every check spelled out. */
export function EligBox({ v, has, onDetails }: { v: Verdict; has: boolean; onDetails: () => void }) {
  return (
    <div className={`eligbox eligbox--${v.status}`}>
      <p className="eligbox__head">
        <EligBadge v={v} full />
        <button type="button" className="link" onClick={onDetails}>
          {has ? "Edit my details" : "Add my details"}
        </button>
      </p>
      {v.note && <p className="eligbox__note">{v.note}</p>}
      <ul className="eligbox__list">
        {v.checks.map((c, i) => (
          <li key={i} className={`elig-${c.status}`}>
            <span className="eligbox__icon" aria-hidden>
              {ICON[c.status]}
            </span>
            <span>
              <b>{c.label}.</b> {c.detail}
            </span>
          </li>
        ))}
      </ul>
      {!has && <p className="fine">Your details stay in this browser. They are never put in a link or sent anywhere.</p>}
    </div>
  );
}
