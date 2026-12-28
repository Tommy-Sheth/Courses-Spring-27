"use client";
import { useCallback, useEffect, useState } from "react";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export type NptelCourse = {
  id: string;
  name: string;
  discipline: string;
  groups: string[];
  sme: string;
  institutes: string[];
  weeks: number | string;
  type: string;
  start: string;
  end: string;
  exam: string;
  enrolBy: string;
  examRegBy: string;
  level: string;
  core: string;
  domain?: string;
  join: string;
  old?: string;
  page?: string;
};
export type NptelEvent = { date: string; end?: string; time?: string; what: string; note?: string; who: "nptel" | "iitb"; key?: boolean };
export type Nptel = {
  term: string;
  checked: string;
  links: Record<"timeline" | "courseList" | "enrol" | "swayam" | "faq" | "ruleBook", string>;
  events: NptelEvent[];
  courses: NptelCourse[];
};

export function useNptel() {
  const [data, setData] = useState<Nptel | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch(`${BASE}/data/nptel.json`, { cache: "no-cache" })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(setData)
      .catch((e) => setError(String(e.message ?? e)));
  }, []);
  return { data, error };
}

/** The moment an event is over, India time: its time of day if it has one, else midnight at the end of its last day. */
export function eventEnds(e: Pick<NptelEvent, "date" | "end" | "time">) {
  return Date.parse(`${e.end ?? e.date}T${e.time ?? "23:59"}:00+05:30`);
}

/** IIT Bombay credits a course would typically count for. 4-week courses have no stated equivalence. */
export function nptelCredits(weeks: number | string): [number, number] | null {
  if (weeks === 12) return [6, 6];
  if (weeks === 8) return [3, 4];
  return null;
}
export const creditLimit = 12;

export function shortlistCredits(courses: NptelCourse[]) {
  let lo = 0;
  let hi = 0;
  let unknown = 0;
  for (const c of courses) {
    const cr = nptelCredits(c.weeks);
    if (cr) {
      lo += cr[0];
      hi += cr[1];
    } else unknown++;
  }
  return { lo, hi, unknown };
}

export type NFilters = { q: string; groups: string[]; institutes: string[]; weeks: string; type: string; level: string; core: string; start: string; exam: string; listed: boolean; sort: "name" | "discipline" | "institute" | "id" };
export const NO_NFILTERS: NFilters = { q: "", groups: [], institutes: [], weeks: "", type: "", level: "", core: "", start: "", exam: "", listed: false, sort: "name" };

export function parseNFilters(p: URLSearchParams): NFilters {
  const sort = p.get("sort") as NFilters["sort"];
  return {
    q: p.get("q") ?? "",
    groups: p.getAll("d"),
    institutes: p.getAll("inst"),
    weeks: p.get("weeks") ?? "",
    type: p.get("type") ?? "",
    level: p.get("level") ?? "",
    core: p.get("core") ?? "",
    start: p.get("start") ?? "",
    exam: p.get("exam") ?? "",
    listed: p.get("short") === "1",
    sort: ["name", "discipline", "institute", "id"].includes(sort) ? sort : "name",
  };
}

export function serializeNFilters(f: NFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q.trim());
  f.groups.forEach((d) => p.append("d", d));
  f.institutes.forEach((d) => p.append("inst", d));
  for (const k of ["weeks", "type", "level", "core", "start", "exam"] as const) if (f[k]) p.set(k, f[k]);
  if (f.listed) p.set("short", "1");
  if (f.sort !== "name") p.set("sort", f.sort);
  return p;
}

export function filterNptel(courses: NptelCourse[], f: NFilters, listed: (id: string) => boolean) {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const out = courses.filter((c) => {
    if (f.listed && !listed(c.id)) return false;
    if (f.groups.length && !f.groups.some((g) => c.groups.includes(g))) return false;
    if (f.institutes.length && !f.institutes.some((i) => c.institutes.includes(i))) return false;
    if (f.weeks && String(c.weeks) !== f.weeks) return false;
    if (f.type && c.type !== f.type) return false;
    if (f.level && !c.level.split("/").includes(f.level)) return false;
    if (f.core && !c.core.split("/").includes(f.core)) return false;
    if (f.start && c.start !== f.start) return false;
    if (f.exam && c.exam !== f.exam) return false;
    if (!words.length) return true;
    const hay = `${c.id} ${c.name} ${c.sme} ${c.discipline} ${c.institutes.join(" ")} ${c.domain ?? ""}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  const key = (c: NptelCourse) => (f.sort === "discipline" ? c.groups[0] + c.name : f.sort === "institute" ? (c.institutes[0] ?? "") + c.name : f.sort === "id" ? c.id : c.name);
  return out.sort((a, b) => key(a).localeCompare(key(b), "en", { numeric: true }));
}

/** Shortlisted course ids and the IIT Bombay course matched to each. This browser only, never in a link. */
const KEY = "course-finder.nptel.v1";
export type Picks = Record<string, string>;

export function useNptelPicks() {
  const [picks, setPicks] = useState<Picks>({});
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      if (v && typeof v === "object" && !Array.isArray(v)) setPicks(Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string")));
    } catch {
      /* start empty */
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(picks));
    } catch {
      /* storage blocked: lasts for this visit */
    }
  }, [picks, ready]);
  const has = useCallback((id: string) => id in picks, [picks]);
  const toggle = useCallback(
    (id: string) =>
      setPicks((p) => {
        const { [id]: was, ...rest } = p;
        return was === undefined ? { ...p, [id]: "" } : rest;
      }),
    [],
  );
  const match = useCallback((id: string, iitb: string) => setPicks((p) => (id in p ? { ...p, [id]: iitb } : p)), []);
  const clear = useCallback(() => setPicks({}), []);
  return { picks, has, toggle, match, clear };
}
