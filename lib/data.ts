"use client";
import { useEffect, useMemo, useState } from "react";
import type { Catalog, Course, Grades, Offering, Professor } from "./types";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function profKey(name: string) {
  return name
    .toLowerCase()
    .replace(/^(prof\.?|dr\.?)\s+/, "")
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type Data = {
  catalog: Catalog;
  grades: Grades;
  courses: Course[];
  byCode: Map<string, Course>;
  offeringsByCode: Map<string, Offering[]>;
  professors: Professor[];
  profByKey: Map<string, Professor>;
  depts: string[];
};

function index(catalog: Catalog, grades: Grades): Data {
  const byCode = new Map(catalog.courses.map((c) => [c.code, c]));
  const offeringsByCode = new Map<string, Offering[]>();
  for (const o of grades.offerings) {
    const list = offeringsByCode.get(o.code) ?? [];
    list.push(o);
    offeringsByCode.set(o.code, list);
  }
  for (const list of offeringsByCode.values()) list.sort((a, b) => b.semKey.localeCompare(a.semKey));

  const profs = new Map<string, Professor>();
  const touch = (name: string) => {
    const key = profKey(name);
    if (!key) return null;
    let p = profs.get(key);
    if (!p) {
      p = { key, name, depts: [], teachingNow: [], offerings: [] };
      profs.set(key, p);
    }
    return p;
  };
  for (const c of catalog.courses) {
    for (const s of c.sections) {
      for (const n of s.instructors) {
        const p = touch(n);
        if (!p) continue;
        if (!p.teachingNow.includes(c.code)) p.teachingNow.push(c.code);
        if (!p.depts.includes(c.dept)) p.depts.push(c.dept);
      }
    }
  }
  for (const o of grades.offerings) {
    for (const n of o.instructors) {
      const p = touch(n);
      if (p && !p.offerings.includes(o)) p.offerings.push(o);
    }
  }
  for (const p of profs.values()) p.offerings.sort((a, b) => b.semKey.localeCompare(a.semKey) || a.code.localeCompare(b.code));
  const professors = [...profs.values()].sort((a, b) => a.name.localeCompare(b.name));
  return {
    catalog,
    grades,
    courses: catalog.courses,
    byCode,
    offeringsByCode,
    professors,
    profByKey: profs,
    depts: [...new Set(catalog.courses.map((c) => c.dept))].sort(),
  };
}

export function useData() {
  const [raw, setRaw] = useState<{ catalog: Catalog; grades: Grades } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([
      fetch(`${BASE}/data/catalog.json`).then((r) => {
        if (!r.ok) throw new Error(`catalog.json: HTTP ${r.status}`);
        return r.json();
      }),
      fetch(`${BASE}/data/grades.json`)
        .then((r) => (r.ok ? r.json() : { meta: { updated: "", semesters: [] }, offerings: [] }))
        .catch(() => ({ meta: { updated: "", semesters: [] }, offerings: [] })),
    ])
      .then(([catalog, grades]) => setRaw({ catalog, grades }))
      .catch((e) => setError(String(e.message ?? e)));
  }, []);
  const data = useMemo(() => (raw ? index(raw.catalog, raw.grades) : null), [raw]);
  return { data, error };
}

/** Course level from its number: "CS 213" → 200, "CS6011" → 600. */
export function courseLevel(code: string) {
  const m = code.match(/(\d)\d*/);
  return m ? Number(m[1]) * 100 : null;
}

export function allSlots(c: Course) {
  return [...new Set(c.sections.flatMap((s) => s.slots))];
}

export function allInstructors(c: Course) {
  return [...new Set(c.sections.flatMap((s) => s.instructors))];
}
