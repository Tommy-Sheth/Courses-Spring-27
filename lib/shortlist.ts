"use client";
import { useCallback, useEffect, useState } from "react";

/** Pre-registration shortlist: course codes per round group, in priority order. This browser only. */
const KEY = "course-finder.shortlist.v1";
export type Shortlist = Record<string, string[]>;

function read(): Shortlist {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter(([, xs]) => Array.isArray(xs)).map(([k, xs]) => [k, (xs as unknown[]).filter((x): x is string => typeof x === "string")]));
  } catch {
    return {};
  }
}

export function useShortlist() {
  const [list, setList] = useState<Shortlist>({});
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setList(read());
    setReady(true);
    const on = (e: StorageEvent) => e.key === KEY && setList(read());
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      /* storage blocked: lasts for this visit */
    }
  }, [list, ready]);

  const has = useCallback((g: string, code: string) => (list[g] ?? []).includes(code), [list]);
  const toggle = useCallback(
    (g: string, code: string) => setList((l) => ({ ...l, [g]: (l[g] ?? []).includes(code) ? (l[g] ?? []).filter((c) => c !== code) : [...(l[g] ?? []), code] })),
    [],
  );
  const move = useCallback(
    (g: string, code: string, dir: -1 | 1) =>
      setList((l) => {
        const xs = (l[g] ?? []).slice();
        const i = xs.indexOf(code);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= xs.length) return l;
        [xs[i], xs[j]] = [xs[j], xs[i]];
        return { ...l, [g]: xs };
      }),
    [],
  );
  const clear = useCallback(() => setList({}), []);
  const count = Object.values(list).reduce((s, xs) => s + xs.length, 0);
  return { list, has, toggle, move, clear, count };
}
