"use client";
import { useCallback, useEffect, useState } from "react";
import type { Data } from "./data";
import type { Course, Profile, Restriction, RoundRule, WhoMatch, WhoRule } from "./types";

/*
 * "My details" for eligibility checks. Stored in this browser's localStorage only:
 * never put in a link, never sent to a server (the site has none), and cleared with one button.
 */
const KEY = "course-finder.profile.v1";
export const EMPTY_PROFILE: Profile = { program: "", dept: "", batch: "", standing: "", cpi: "", done: [] };

function read(): Profile {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    const strings = (x: unknown) => (Array.isArray(x) ? x.filter((y): y is string => typeof y === "string") : []);
    return v && typeof v === "object" ? { ...EMPTY_PROFILE, ...v, done: strings(v.done), minors: strings(v.minors) } : EMPTY_PROFILE;
  } catch {
    return EMPTY_PROFILE;
  }
}

export function useProfile() {
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setProfile(read());
    setReady(true);
    const on = (e: StorageEvent) => e.key === KEY && setProfile(read());
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      if (profileIsEmpty(profile)) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, JSON.stringify(profile));
    } catch {
      /* storage blocked: details last for this visit only */
    }
  }, [profile, ready]);
  const update = useCallback((patch: Partial<Profile>) => setProfile((p) => ({ ...p, ...patch })), []);
  const clear = useCallback(() => setProfile(EMPTY_PROFILE), []);
  return { profile, update, clear, ready, has: !profileIsEmpty(profile) };
}

export const profileIsEmpty = (p: Profile) => !p.program && !p.dept && !p.batch && !p.standing && !p.cpi && p.done.length === 0 && !(p.minors ?? []).length;

/** Course codes in any text, normalised to the site's form ("cs213" → "CS 213", "CS6011" → "CS 6011"). */
export function codesIn(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.toUpperCase().matchAll(/\b([A-Z]{2,4})\s?(\d{3,4}[A-Z]?)\b/g)) out.add(`${m[1]} ${m[2]}`);
  return [...out];
}
const norm = (code: string) => code.replace(/\s+/g, "").toUpperCase();

/* ---------- verdicts */

export type Status = "yes" | "no" | "unknown";
export type Check = { label: string; status: Status; detail: string };
export type Verdict = { status: Status; checks: Check[]; note?: string };

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const listText = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "details");
const missing = (what: string[]) => `Add your ${listText(what)} in My details to check this.`;

/** High-demand "Who can apply" lines: every field the line names must match. */
function lineMatches(m: WhoMatch, p: Profile): boolean | null {
  const need: string[] = [];
  if (m.program && !p.program) need.push("programme");
  if (m.dept && !p.dept) need.push("department");
  if (m.batch && !p.batch) need.push("batch");
  if (need.length) return null;
  return (!m.program || same(m.program, p.program)) && (!m.dept || same(m.dept, p.dept)) && (!m.batch || m.batch === p.batch);
}
const fieldsOf = (ms: WhoMatch[]) => {
  const f = new Set<string>();
  for (const m of ms) {
    if (m.program) f.add("programme");
    if (m.dept) f.add("department");
    if (m.batch) f.add("batch");
  }
  return [...f];
};

export function whoCheck(rules: WhoRule[], p: Profile): Check {
  const label = "Who can apply";
  const results = rules.map((r) => {
    if (r.mode === "all") return { status: "yes" as Status, why: "Open to everyone" };
    const hits = r.match.map((m) => lineMatches(m, p));
    const unknown = hits.some((h) => h === null) && !hits.some((h) => h === true);
    if (unknown) return { status: "unknown" as Status, why: missing(fieldsOf(r.match)) };
    const hit = hits.some((h) => h === true);
    const sec = r.section ? `Section ${r.section}: ` : "";
    if (r.mode === "only") return hit ? { status: "yes" as Status, why: `${sec}your programme is on the list` } : { status: "no" as Status, why: `${sec}only for listed programmes, departments or batches` };
    return hit ? { status: "no" as Status, why: `${sec}your programme or batch is excluded` } : { status: "yes" as Status, why: `${sec}not in the excluded list` };
  });
  // a course with sections is open if any section is
  const pick = results.find((x) => x.status === "yes") ?? results.find((x) => x.status === "unknown") ?? results[0];
  return { label, status: pick.status, detail: pick.why };
}

/** HASMED / Minor rows: open if you match an Allow row and no Deny row. "All" (empty list) matches everyone. */
export function roundCheck(rules: RoundRule[], p: Profile): Check {
  const label = "Round criteria";
  const need = new Set<string>();
  const match = (r: RoundRule): boolean | null => {
    let unknown = false;
    const test = (list: string[], val: string, what: string, eq = same) => {
      if (!list.length) return true;
      if (!val) {
        need.add(what);
        unknown = true;
        return true;
      }
      return list.some((x) => eq(x, val));
    };
    const ok =
      test(r.batches, p.batch, "batch", (a, b) => a === b) &&
      test(r.depts, p.dept, "department") &&
      test(r.programs, p.program, "programme") &&
      test(r.standing.map(String), p.standing, "academic standing", (a, b) => a === b) &&
      (() => {
        if (r.cpi[0] <= 0 && r.cpi[1] >= 10) return true;
        if (!p.cpi) {
          need.add("CPI");
          unknown = true;
          return true;
        }
        const c = Number(p.cpi);
        return c >= r.cpi[0] && c <= r.cpi[1];
      })();
    return ok ? (unknown ? null : true) : false;
  };
  const allows = rules.filter((r) => r.allow).map(match);
  const denies = rules.filter((r) => !r.allow).map(match);
  if (denies.some((d) => d === true)) return { label, status: "no", detail: "A Deny row of this course matches you" };
  if (allows.some((a) => a === true)) return denies.some((d) => d === null) ? { label, status: "unknown", detail: missing([...need]) } : { label, status: "yes", detail: "You match an Allow row" };
  if (allows.some((a) => a === null)) return { label, status: "unknown", detail: missing([...need]) };
  return { label, status: "no", detail: "No Allow row matches your batch, department, programme, standing or CPI" };
}

/**
 * Registration restrictions of a running course. ASC lists rows such as "CSE B.Tech: allow" plus a catch-all
 * "ALL ALL ALL: deny", or "ALL: allow" plus "B.Tech: deny", so the most specific matching row decides
 * (a tie goes to deny). When some of your details are missing, every possibility is tried: if they all
 * give the same answer that is the answer, otherwise it can't be told yet.
 */
export function restrictionCheck(rs: Restriction[], p: Profile): Check | null {
  if (!rs.length) return null;
  const label = "Regular registration";
  const F = ["batch", "dept", "program"] as const;
  const have = { batch: p.batch, dept: p.dept, program: p.program };
  const OTHER = "\u0000";
  const cands = F.map((f) => (have[f] ? [have[f]] : [...new Set(rs.map((r) => r[f]).filter((x) => x && x !== "ALL")), OTHER]));
  const hit = (rule: string, v: string, eq: (a: string, b: string) => boolean) => !rule || rule === "ALL" || (v !== OTHER && eq(rule, v));
  const spec = (r: Restriction) => F.filter((f) => r[f] && r[f] !== "ALL").length;
  const decide = (b: string, d: string, pr: string) => {
    const m = rs.filter((r) => hit(r.batch, b, (x, y) => x === y) && hit(r.dept, d, same) && hit(r.program, pr, same));
    if (!m.length) return rs.some((r) => r.allow) ? "deny" : "allow";
    const top = Math.max(...m.map(spec));
    const deny = m.filter((r) => spec(r) === top).find((r) => !r.allow);
    return deny ? (deny.overridable ? "override" : "deny") : "allow";
  };
  const out = new Set<string>();
  outer: for (const b of cands[0])
    for (const d of cands[1])
      for (const pr of cands[2]) {
        out.add(decide(b, d, pr));
        if (out.size > 1) break outer;
      }
  if (out.size > 1) {
    const names = { batch: "batch", dept: "department", program: "programme" };
    return { label, status: "unknown", detail: missing(F.filter((f) => !have[f] && cands[F.indexOf(f)].length > 1).map((f) => names[f])) };
  }
  const o = [...out][0];
  if (o === "allow") return { label, status: "yes", detail: "Open to your programme, department and batch" };
  if (o === "override") return { label, status: "unknown", detail: "Restricted for you, but the instructor can let you in" };
  return { label, status: "no", detail: "Not open to your programme, department or batch" };
}

/**
 * Prerequisite text from ASC's sheet: "CS 213 AND CS 218", "AE 152 OR AE 153", rows joined by ";"
 * (each row is one way to qualify). AND binds tighter than OR. Equivalent courses count.
 */
export function prereqCheck(text: string | undefined, done: string[], equivalentsOf: (code: string) => string[] = () => []): Check | null {
  if (!text) return null;
  const label = "Prerequisites";
  const codes = codesIn(text);
  if (!codes.length) return { label, status: "unknown", detail: `ASC lists: "${text}". Check this one yourself.` };
  if (!done.length) return { label, status: "unknown", detail: `Needs ${text}. Add the courses you have done in My details to check.` };
  const have = new Set(done.map(norm));
  const has = (c: string) => have.has(norm(c)) || equivalentsOf(c).some((e) => have.has(norm(e)));
  const alts = text.split(";").map((alt) =>
    alt
      .split(/\bOR\b|\//i)
      .map((g) => codesIn(g))
      .filter((g) => g.length),
  );
  // each ";"-row: OR of AND-groups. Rows split by OR first, then AND inside each group.
  const rowOk = (row: string[][]) => row.some((andGroup) => andGroup.every(has));
  const ok = alts.some((row) => row.length && rowOk(row));
  const missingCodes = codes.filter((c) => !has(c));
  return ok
    ? { label, status: "yes", detail: `You have done ${codes.filter(has).join(", ")}` }
    : { label, status: "no", detail: `Needs ${text}; not in your list: ${missingCodes.join(", ")}` };
}

const and = (...xs: Status[]): Status => (xs.includes("no") ? "no" : xs.includes("unknown") ? "unknown" : "yes");
const or = (...xs: Status[]): Status => (xs.includes("yes") ? "yes" : xs.includes("unknown") ? "unknown" : "no");
const roundName = (name: string) => `${name.replace(/ courses$/i, "")} round`;

/**
 * Everything we can check for one course. Ways in: regular registration (restrictions, plus "Who can apply"
 * for high-demand courses) or a HASMED / Minor round; any open way counts. Prerequisites apply to all of them.
 */
export function courseVerdict(code: string, data: Data, p: Profile): Verdict {
  const course: Course | undefined = data.byCode.get(code);
  // a course the student made up has no ASC rules to check
  if (course?.local === "added") return { status: "unknown", checks: [{ label: "Eligibility", status: "unknown", detail: "You added this course yourself, so it isn't checked against ASC's rules" }] };
  const entries = data.preregByCode.get(code) ?? [];
  const checks: Check[] = [];
  let regular: Status = "yes";
  for (const e of entries.filter((x) => x.course.who)) {
    const c = whoCheck(e.course.who!, p);
    checks.push({ ...c, label: "High-demand: who can apply" });
    regular = and(regular, c.status);
  }
  const rc = course ? restrictionCheck(course.restrictions ?? [], p) : null;
  if (rc) {
    checks.push(rc);
    regular = and(regular, rc.status);
  }
  const rounds = entries
    .filter((x) => x.course.rules)
    .map((e) => ({ ...roundCheck(e.course.rules!, p), label: roundName(e.group.name) }));
  checks.push(...rounds);
  const access = or(regular, ...rounds.map((r) => r.status));
  const eq = (c: string) => codesIn(data.byCode.get(c)?.equivalents ?? "");
  const pc = prereqCheck(course?.prerequisites, p.done, eq);
  if (pc) checks.push(pc);
  if (!checks.length) return { status: "yes", checks: [{ label: "Eligibility", status: "yes", detail: "ASC lists no restriction or prerequisite for this course" }] };
  const status = and(access, pc?.status ?? "yes");
  const viaRound = regular !== "yes" && rounds.find((r) => r.status === "yes");
  return { status, checks, note: viaRound && status !== "no" ? `Open to you through the ${viaRound.label}, not regular registration.` : undefined };
}

/** Verdict for one pre-registration entry only (used on the Pre-registration tab). */
export function preregVerdict(code: string, groupId: string, data: Data, p: Profile): Verdict {
  const e = (data.preregByCode.get(code) ?? []).find((x) => x.group.id === groupId);
  const checks: Check[] = [];
  if (e?.course.who) checks.push(whoCheck(e.course.who, p));
  if (e?.course.rules) checks.push(roundCheck(e.course.rules, p));
  const course = data.byCode.get(code);
  const eq = (c: string) => codesIn(data.byCode.get(c)?.equivalents ?? "");
  const pc = prereqCheck(course?.prerequisites, p.done, eq);
  if (pc) checks.push(pc);
  if (!checks.length) checks.push({ label: "Eligibility", status: "yes", detail: "No criteria listed" });
  return { status: and(...checks.map((c) => c.status)), checks };
}

export const STATUS_TEXT: Record<Status, string> = { yes: "You can take it", no: "Not open to you", unknown: "Can't tell yet" };
