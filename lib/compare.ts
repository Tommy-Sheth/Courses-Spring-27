"use client";
import { useCallback, useEffect, useState } from "react";

/** Up to three courses picked for side-by-side comparison. Course codes only; kept in this browser. */
const KEY = "course-finder.compare.v1";
export const MAX_COMPARE = 3;

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, MAX_COMPARE) : [];
  } catch {
    return [];
  }
}

export function useCompare() {
  const [codes, setCodes] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setCodes(read());
    setReady(true);
    const on = (e: StorageEvent) => e.key === KEY && setCodes(read());
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(codes));
    } catch {
      /* storage blocked */
    }
  }, [codes, ready]);
  const has = useCallback((c: string) => codes.includes(c), [codes]);
  const toggle = useCallback((c: string) => setCodes((x) => (x.includes(c) ? x.filter((y) => y !== c) : x.length >= MAX_COMPARE ? [...x.slice(1), c] : [...x, c])), []);
  const set = useCallback((list: string[]) => setCodes(list.slice(0, MAX_COMPARE)), []);
  return { codes, has, toggle, set, clear: () => setCodes([]) };
}
