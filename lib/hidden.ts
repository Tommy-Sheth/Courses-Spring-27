"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * Courses and departments the student has hidden to declutter the lists.
 * Kept in this browser only (never in a link), and undone with one click.
 */
const KEY = "course-finder.hidden.v1";
/** keep: courses shown even though their department is hidden */
export type Hidden = { courses: string[]; depts: string[]; keep: string[] };
const EMPTY: Hidden = { courses: [], depts: [], keep: [] };

const strings = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : []);
function read(): Hidden {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return v && typeof v === "object" ? { courses: strings(v.courses), depts: strings(v.depts), keep: strings(v.keep) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

export type Undo = { text: string; undo: () => void; id: number };

export function useHidden() {
  const [hidden, setHidden] = useState<Hidden>(EMPTY);
  const [ready, setReady] = useState(false);
  const [last, setLast] = useState<Undo | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    setHidden(read());
    setReady(true);
    const on = (e: StorageEvent) => e.key === KEY && setHidden(read());
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      if (!hidden.courses.length && !hidden.depts.length && !hidden.keep.length) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, JSON.stringify(hidden));
    } catch {
      /* storage blocked: lasts for this visit */
    }
  }, [hidden, ready]);

  const courseSet = useMemo(() => new Set(hidden.courses), [hidden.courses]);
  const deptSet = useMemo(() => new Set(hidden.depts), [hidden.depts]);
  const keepSet = useMemo(() => new Set(hidden.keep), [hidden.keep]);

  /** Why a course is hidden, or null: "course" beats "dept" so unhiding is a single click. */
  const why = useCallback(
    (code: string, dept: string): "course" | "dept" | null => (courseSet.has(code) ? "course" : deptSet.has(dept) && !keepSet.has(code) ? "dept" : null),
    [courseSet, deptSet, keepSet],
  );

  const remember = (text: string, before: Hidden) => {
    seq.current += 1;
    setLast({ text, undo: () => setHidden(before), id: seq.current });
  };

  const hideCourse = useCallback(
    (code: string) => {
      setHidden((h) => {
        if (h.courses.includes(code)) return h;
        remember(`Hid ${code}`, h);
        return { ...h, courses: [...h.courses, code], keep: h.keep.filter((c) => c !== code) };
      });
    },
    [],
  );
  const showCourse = useCallback(
    (code: string, dept: string) =>
      setHidden((h) => ({ ...h, courses: h.courses.filter((c) => c !== code), keep: h.depts.includes(dept) && !h.keep.includes(code) ? [...h.keep, code] : h.keep })),
    [],
  );
  const hideDept = useCallback((dept: string) => {
    setHidden((h) => {
      if (h.depts.includes(dept)) return h;
      remember(`Hid all ${dept} courses`, h);
      return { ...h, depts: [...h.depts, dept] };
    });
  }, []);
  const showDept = useCallback((dept: string) => setHidden((h) => ({ ...h, depts: h.depts.filter((d) => d !== dept) })), []);
  const setDepts = useCallback((depts: string[]) => setHidden((h) => ({ ...h, depts, keep: depts.length ? h.keep : [] })), []);
  const clear = useCallback(() => {
    setHidden((h) => {
      if (h.courses.length || h.depts.length) remember("Showing everything again", h);
      return EMPTY;
    });
  }, []);
  const dismiss = useCallback(() => setLast(null), []);

  return { hidden, why, hideCourse, showCourse, hideDept, showDept, setDepts, clear, last, dismiss, any: hidden.courses.length + hidden.depts.length > 0 };
}
