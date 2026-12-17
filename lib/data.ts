"use client";
import { useEffect, useMemo, useState } from "react";
import type { Catalog, Changes, Course, Grades, Minor, MinorBasket, MinorsData, Offering, PreregCourse, PreregData, PreregGroup, Professor } from "./types";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function profKey(name: string) {
  return name
    .toLowerCase()
    .replace(/^(prof\.?|dr\.?)\s+/, "")
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type PreregEntry = { group: PreregGroup; course: PreregCourse };
export type MinorEntry = { minor: Minor; basket: MinorBasket };

export type Data = {
  catalog: Catalog;
  grades: Grades;
  prereg: PreregData | null;
  preregByCode: Map<string, PreregEntry[]>;
  minors: MinorsData | null;
  /** which minor baskets list a course */
  minorsByCode: Map<string, MinorEntry[]>;
  changes: Changes | null;
  /** Department name for a code prefix ("CS" → "Computer Science and Engineering"), from running courses. */
  deptOfPrefix: Map<string, string>;
  /** Every programme and department name the eligibility rules use, for the "My details" form. */
  programs: string[];
  profileDepts: string[];
  courses: Course[];
  byCode: Map<string, Course>;
  offeringsByCode: Map<string, Offering[]>;
  professors: Professor[];
  profByKey: Map<string, Professor>;
  depts: string[];
};

export const prefixOf = (code: string) => code.match(/^[A-Z]+/)?.[0] ?? code;

/** Builds the lookups the site uses. Exported for tests. */
export function index(catalog: Catalog, grades: Grades, prereg: PreregData | null, minors: MinorsData | null, changes: Changes | null): Data {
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

  const preregByCode = new Map<string, PreregEntry[]>();
  for (const group of prereg?.groups ?? []) for (const course of group.courses) preregByCode.set(course.code, [...(preregByCode.get(course.code) ?? []), { group, course }]);
  const minorsByCode = new Map<string, MinorEntry[]>();
  for (const minor of minors?.minors ?? [])
    for (const basket of minor.baskets)
      for (const it of basket.items)
        for (const code of it.codes) {
          const list = minorsByCode.get(code) ?? [];
          if (!list.some((e) => e.minor.id === minor.id)) list.push({ minor, basket });
          minorsByCode.set(code, list);
        }
  const deptOfPrefix = new Map<string, string>();
  for (const c of catalog.courses) if (!deptOfPrefix.has(prefixOf(c.code))) deptOfPrefix.set(prefixOf(c.code), c.dept);

  const programs = new Set<string>();
  const profileDepts = new Set<string>(catalog.courses.map((c) => c.dept));
  for (const c of catalog.courses) for (const r of c.restrictions ?? []) {
    if (r.program && r.program !== "ALL") programs.add(r.program);
    if (r.dept && r.dept !== "ALL") profileDepts.add(r.dept);
  }
  for (const g of prereg?.groups ?? []) for (const c of g.courses) {
    for (const w of c.who ?? []) for (const m of w.match) {
      if (m.program) programs.add(m.program);
      if (m.dept) profileDepts.add(m.dept);
    }
    for (const r of c.rules ?? []) {
      r.programs.forEach((x) => programs.add(x));
      r.depts.forEach((x) => profileDepts.add(x));
    }
  }

  return {
    catalog,
    grades,
    prereg,
    preregByCode,
    minors,
    minorsByCode,
    changes,
    deptOfPrefix,
    programs: [...programs].sort(),
    profileDepts: [...profileDepts].filter(Boolean).sort(),
    courses: catalog.courses,
    byCode,
    offeringsByCode,
    professors,
    profByKey: profs,
    depts: [...new Set(catalog.courses.map((c) => c.dept))].sort(),
  };
}

export function useData() {
  const [raw, setRaw] = useState<{ catalog: Catalog; grades: Grades; prereg: PreregData | null; minors: MinorsData | null; changes: Changes | null } | null>(null);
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
      ...["prereg", "minors", "changes"].map((f) =>
        fetch(`${BASE}/data/${f}.json`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ),
    ])
      .then(([catalog, grades, prereg, minors, changes]) => setRaw({ catalog, grades, prereg, minors, changes }))
      .catch((e) => setError(String(e.message ?? e)));
  }, []);
  const data = useMemo(() => (raw ? index(raw.catalog, raw.grades, raw.prereg, raw.minors, raw.changes) : null), [raw]);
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
