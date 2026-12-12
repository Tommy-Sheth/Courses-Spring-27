"use client";
import { useEffect } from "react";
import type { Undo } from "@/lib/hidden";

const Eye = ({ off }: { off: boolean }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
    {off && <path d="M4 4l16 16" />}
  </svg>
);

export const hiddenDeptsText = (v: string[]) => (v.length ? `${v.length} dept${v.length > 1 ? "s" : ""} hidden` : "Hide departments");

/** Row button: hides a course, or brings it back when it is already hidden. */
export function HideButton({ code, hiddenBy, onHide, onShow }: { code: string; hiddenBy: "course" | "dept" | null; onHide: () => void; onShow: () => void }) {
  const label = hiddenBy === "dept" ? `Show ${code} (its department is hidden)` : hiddenBy ? `Show ${code} again` : `Hide ${code}`;
  return (
    <button type="button" className={`hide ${hiddenBy ? "hide--on" : ""}`} onClick={hiddenBy ? onShow : onHide} aria-label={label} title={label}>
      <Eye off={!hiddenBy} />
    </button>
  );
}

/** "Hid CS 101 · Undo", bottom of the screen, for a few seconds. */
export function UndoToast({ last, onDismiss }: { last: Undo | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!last) return;
    const t = setTimeout(onDismiss, 6000);
    return () => clearTimeout(t);
  }, [last, onDismiss]);
  if (!last) return null;
  return (
    <div className="toast" role="status" key={last.id}>
      <span>{last.text}</span>
      <button
        type="button"
        onClick={() => {
          last.undo();
          onDismiss();
        }}
      >
        Undo
      </button>
      <button type="button" className="toast__x" onClick={onDismiss} aria-label="Dismiss">
        ✕
      </button>
    </div>
  );
}
