"use client";
import { useCallback, useEffect, useState } from "react";
import type { PlanItem, Role } from "./types";

const KEY = "course-finder.plan.v2";

function read(): PlanItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v)
      ? v
          .filter((x) => x && typeof x.code === "string")
          .map((x) => ({ code: x.code, section: Number(x.section) || 0, ...(["fixed", "must", "maybe"].includes(x.role) ? { role: x.role as Role } : {}) }))
      : [];
  } catch {
    return [];
  }
}

const ROLE_TAG: Record<Role, string> = { fixed: "f", must: "", maybe: "y" };
const TAG_ROLE: Record<string, Role> = { f: "fixed", y: "maybe" };

/** Plan shared through a link: #/planner?p=CS%20213.0,MA%20214.1.f (f = fixed, y = maybe) */
export function planFromHash(hash: string): PlanItem[] | null {
  const m = hash.match(/[?&]p=([^&]*)/);
  if (!m) return null;
  return decodeURIComponent(m[1])
    .split(",")
    .filter(Boolean)
    .map((tok) => {
      const [code, sec = "0", tag = ""] = tok.split(".");
      const role = TAG_ROLE[tag];
      return { code, section: Number(sec) || 0, ...(role ? { role } : {}) };
    });
}

export function planToParam(plan: PlanItem[]) {
  return encodeURIComponent(plan.map((p) => `${p.code}.${p.section}${p.role && ROLE_TAG[p.role] ? "." + ROLE_TAG[p.role] : ""}`).join(","));
}

export function usePlan() {
  const [plan, setPlan] = useState<PlanItem[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setPlan(read());
    setReady(true);
    const onStorage = (e: StorageEvent) => e.key === KEY && setPlan(read());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(plan));
    } catch {
      /* storage unavailable: plan lives for this visit only */
    }
  }, [plan, ready]);

  const has = useCallback((code: string) => plan.some((p) => p.code === code), [plan]);
  const add = useCallback(
    (code: string, section = 0, role?: Role) => setPlan((p) => (p.some((x) => x.code === code) ? (role ? p.map((x) => (x.code === code ? { ...x, section, role } : x)) : p) : [...p, { code, section, ...(role ? { role } : {}) }])),
    [],
  );
  const setRole = useCallback((code: string, role: Role) => setPlan((p) => p.map((x) => (x.code === code ? { ...x, role } : x))), []);
  const remove = useCallback((code: string) => setPlan((p) => p.filter((x) => x.code !== code)), []);
  const toggle = useCallback((code: string, section = 0) => setPlan((p) => (p.some((x) => x.code === code) ? p.filter((x) => x.code !== code) : [...p, { code, section }])), []);
  const setSection = useCallback((code: string, section: number) => setPlan((p) => p.map((x) => (x.code === code ? { ...x, section } : x))), []);
  const move = useCallback(
    (code: string, dir: -1 | 1) =>
      setPlan((p) => {
        const i = p.findIndex((x) => x.code === code);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= p.length) return p;
        const next = p.slice();
        [next[i], next[j]] = [next[j], next[i]];
        return next;
      }),
    [],
  );
  const replace = useCallback((items: PlanItem[]) => setPlan(items), []);
  return { plan, has, add, remove, toggle, setSection, setRole, move, replace, ready };
}
