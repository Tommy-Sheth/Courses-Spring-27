"use client";
/**
 * Manual overrides: courses, tutorials and venues the student edits or adds by hand.
 * They live in this browser only (localStorage), sit on top of ASC's data and win over it.
 * `withOverrides` returns the very same Data object when there are none, so people who never
 * use the feature see no change at all.
 */
import { useCallback, useEffect, useState } from "react";
import type { Data } from "./data";
import { prefixOf } from "./data";
import { SLOTS, sectionSessions, slotLabel, DAYS } from "./slots";
import type { Course, Meeting, Section } from "./types";

const KEY = "course-finder.overrides.v1";
export const OV_TYPES = ["Theory", "Lab", "Tutorial", "Other"] as const;
export const OV_LIMITS = { courses: 60, sections: 12, meetings: 10, instructors: 6 };

export type OvMeeting = { day: string; start: string; end: string; slot?: string; venue?: string };
export type OvSection = { division?: string; instructors: string[]; limit?: number | null; venue?: string; meetings: OvMeeting[] };
export type OvCourse = {
  code: string;
  kind: "edit" | "add";
  name?: string;
  credits?: number | null;
  dept?: string;
  type?: string;
  note?: string;
  /** Replaces ASC's sections completely when set; null on an edit means "keep ASC's". */
  sections: OvSection[] | null;
  /** Fingerprint of ASC's sections when the edit was saved, to warn when ASC changes underneath. */
  baseSig?: string;
  updated: string;
};
export type OvStore = Record<string, OvCourse>;

/* ---------- helpers */

const HM = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const mins = (s: string) => {
  const m = s.match(HM);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
export const normTime = (s: string) => {
  const m = s.trim().match(HM);
  return m ? `${Number(m[1])}:${m[2]}` : null;
};
const cut = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n) : "");

export const normCode = (s: string) => {
  const c = cut(s, 20).toUpperCase().replace(/\s+/g, " ");
  // "CS213" → "CS 213", the way ASC writes codes
  const m = c.match(/^([A-Z]{2,4}) ?(\d{3,4}[A-Z]?)$/);
  return m ? `${m[1]} ${m[2]}` : c;
};
export const validCode = (c: string) => /^[A-Z0-9][A-Z0-9 .\-_]{1,19}$/.test(c);

/** What ASC lists for a section, in the shape the editor and the store use. */
export function ovSectionFrom(sec: Section): OvSection {
  const meetings: OvMeeting[] = sectionSessions(sec).map((s) => ({
    day: DAYS[s.day],
    start: fmtHm(s.start),
    end: fmtHm(s.end),
    slot: s.slot,
    ...(s.venue ? { venue: s.venue } : {}),
  }));
  return { ...(sec.division ? { division: sec.division } : {}), instructors: [...sec.instructors], limit: sec.limit ?? null, ...(sec.venue ? { venue: sec.venue } : {}), meetings };
}
const fmtHm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

/** A cheap fingerprint of ASC's sections, so we can tell when ASC changed a course the student edited. */
export function sectionsSig(sections: Section[]) {
  const s = JSON.stringify(sections.map((x) => [x.division ?? "", x.instructors, x.limit ?? null, x.venue ?? "", sectionSessions(x).map((m) => [m.day, m.start, m.end, m.venue ?? ""])]));
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/* ---------- read / sanitise */

function cleanMeeting(x: unknown): OvMeeting | null {
  const m = x as Record<string, unknown> | null;
  if (!m || typeof m !== "object") return null;
  const day = DAYS.find((d) => d === m.day);
  const start = typeof m.start === "string" ? normTime(m.start) : null;
  const end = typeof m.end === "string" ? normTime(m.end) : null;
  if (!day || !start || !end || mins(start) >= mins(end)) return null;
  const slot = cut(m.slot, 8);
  const venue = cut(m.venue, 60);
  return { day, start, end, ...(slot ? { slot } : {}), ...(venue ? { venue } : {}) };
}

function cleanSection(x: unknown): OvSection | null {
  const s = x as Record<string, unknown> | null;
  if (!s || typeof s !== "object") return null;
  const meetings = (Array.isArray(s.meetings) ? s.meetings : []).map(cleanMeeting).filter((m): m is OvMeeting => !!m).slice(0, OV_LIMITS.meetings);
  const instructors = (Array.isArray(s.instructors) ? s.instructors : []).map((n) => cut(n, 60)).filter(Boolean).slice(0, OV_LIMITS.instructors);
  const division = cut(s.division, 20);
  const venue = cut(s.venue, 60);
  const limit = typeof s.limit === "number" && Number.isFinite(s.limit) && s.limit >= 0 ? Math.floor(s.limit) : null;
  return { ...(division ? { division } : {}), instructors, limit, ...(venue ? { venue } : {}), meetings };
}

export function cleanCourse(x: unknown): OvCourse | null {
  const c = x as Record<string, unknown> | null;
  if (!c || typeof c !== "object" || typeof c.code !== "string") return null;
  const code = normCode(c.code);
  if (!validCode(code) || (c.kind !== "edit" && c.kind !== "add")) return null;
  const sections = Array.isArray(c.sections) ? c.sections.map(cleanSection).filter((s): s is OvSection => !!s).slice(0, OV_LIMITS.sections) : null;
  if (c.kind === "add" && (!sections || sections.length === 0)) return null;
  const name = cut(c.name, 120);
  const dept = cut(c.dept, 80);
  const note = typeof c.note === "string" ? c.note.replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").trim().slice(0, 600) : "";
  const credits = typeof c.credits === "number" && Number.isFinite(c.credits) && c.credits >= 0 && c.credits <= 40 ? c.credits : c.credits === null ? null : undefined;
  const type = OV_TYPES.find((t) => t === c.type);
  const baseSig = cut(c.baseSig, 12);
  return {
    code,
    kind: c.kind,
    ...(name ? { name } : {}),
    ...(credits !== undefined ? { credits } : {}),
    ...(dept ? { dept } : {}),
    ...(type ? { type } : {}),
    ...(note ? { note } : {}),
    sections,
    ...(baseSig ? { baseSig } : {}),
    updated: typeof c.updated === "string" ? cut(c.updated, 30) : new Date(0).toISOString(),
  };
}

export function cleanStore(raw: unknown): OvStore {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.values(raw as object) : [];
  const out: OvStore = {};
  for (const x of list) {
    const c = cleanCourse(x);
    if (c && Object.keys(out).length < OV_LIMITS.courses) out[c.code] = c;
  }
  return out;
}

function read(): OvStore {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? cleanStore(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

/* ---------- merge */

export type OvInfo = {
  /** edits whose course ASC no longer lists */
  orphans: string[];
  /** edits where ASC's sections changed since they were saved */
  stale: string[];
  /** "add" entries whose code ASC lists now; they act as edits */
  conflicts: string[];
};

export type OvData = Data & { ascByCode: Map<string, Course>; ov: OvStore; ovInfo: OvInfo };

function toSection(o: OvSection): Section {
  const meetings: Meeting[] = o.meetings.map((m) => ({ day: m.day, slot: m.slot || "manual", start: m.start, end: m.end, ...(m.venue || o.venue ? { venue: m.venue || o.venue } : {}) }));
  const slots = [...new Set(meetings.map((m) => m.slot).filter((s) => s in SLOTS))];
  return {
    instructors: o.instructors,
    slots,
    slotLabel: slots.length ? slotLabel(slots) : meetings.length ? "Custom" : "No slot",
    meetings,
    ...(o.division ? { division: o.division } : {}),
    limit: o.limit ?? null,
    ...(o.venue ? { venue: o.venue } : {}),
  };
}

export function mergeCourse(ov: OvCourse, asc: Course | undefined, fallbackDept: string): Course {
  const sections = ov.sections ? ov.sections.map(toSection) : asc?.sections ?? [];
  const base: Course = asc ?? { code: ov.code, name: ov.code, dept: fallbackDept, credits: null, sections: [] };
  return {
    ...base,
    code: ov.code,
    name: ov.name ?? base.name,
    dept: ov.dept ?? base.dept,
    credits: ov.credits !== undefined ? ov.credits : base.credits,
    ...(ov.type ? { type: ov.type } : {}),
    sections,
    local: asc ? "edited" : "added",
    ...(ov.note ? { myNote: ov.note } : {}),
  };
}

export function withOverrides(base: Data, store: OvStore): OvData | Data {
  const keys = Object.keys(store);
  if (!keys.length) return base;
  const info: OvInfo = { orphans: [], stale: [], conflicts: [] };
  const replaced = new Map<string, Course>();
  const added: Course[] = [];
  for (const code of keys.sort()) {
    const ov = store[code];
    const asc = base.byCode.get(code);
    if (ov.kind === "edit" && !asc) {
      info.orphans.push(code);
      continue;
    }
    if (ov.kind === "add" && asc) info.conflicts.push(code);
    if (asc && ov.baseSig && ov.baseSig !== sectionsSig(asc.sections)) info.stale.push(code);
    const dept = ov.dept || base.deptOfPrefix.get(prefixOf(code)) || "My additions";
    const merged = mergeCourse(ov, asc, dept);
    if (asc) replaced.set(code, merged);
    else added.push(merged);
  }
  const courses = [...base.courses.map((c) => replaced.get(c.code) ?? c), ...added.sort((a, b) => a.code.localeCompare(b.code))];
  return {
    ...base,
    courses,
    byCode: new Map(courses.map((c) => [c.code, c])),
    depts: [...new Set(courses.map((c) => c.dept))].sort(),
    ascByCode: base.byCode,
    ov: store,
    ovInfo: info,
  };
}

/** The original ASC course behind a course on screen, if the student has edited it. */
export const ascOf = (data: Data | OvData, code: string): Course | undefined => ("ascByCode" in data ? data.ascByCode.get(code) : data.byCode.get(code));
export const ovOf = (data: Data | OvData, code: string): OvCourse | undefined => ("ov" in data ? data.ov[code] : undefined);

/* ---------- storage hook */

export function useOverrides() {
  const [store, setStore] = useState<OvStore>({});
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setStore(read());
    setReady(true);
    const onStorage = (e: StorageEvent) => e.key === KEY && setStore(read());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      if (Object.keys(store).length) localStorage.setItem(KEY, JSON.stringify(store));
      else localStorage.removeItem(KEY);
    } catch {
      /* storage unavailable: edits last for this visit only */
    }
  }, [store, ready]);

  const save = useCallback((c: OvCourse) => setStore((s) => ({ ...s, [c.code]: c })), []);
  const remove = useCallback(
    (code: string) =>
      setStore((s) => {
        if (!(code in s)) return s;
        const { [code]: _gone, ...rest } = s;
        return rest;
      }),
    [],
  );
  const clear = useCallback(() => setStore({}), []);
  /** Merges an exported file. Returns how many entries were taken. */
  const importJson = useCallback((text: string) => {
    let n = 0;
    const parsed = cleanStore(JSON.parse(text));
    n = Object.keys(parsed).length;
    if (n) setStore((s) => ({ ...s, ...parsed }));
    return n;
  }, []);
  const exportJson = useCallback(() => JSON.stringify(Object.values(store), null, 2), [store]);
  return { store, ready, count: Object.keys(store).length, save, remove, clear, importJson, exportJson };
}
export type Overrides = ReturnType<typeof useOverrides>;
