/**
 * Timetable builder: every clash-free choice of sections for the plan, best first.
 *
 * Courses are "fixed" (must take, this section), "must" (must take, any section) or "maybe"
 * (only if it fits). Preferences never rule an option out; they only rank it lower and say why.
 */
import { sectionSessions, type PlacedSession } from "./slots";
import type { Course, Role } from "./types";

export type BuildItem = { code: string; course: Course; role: Role; section: number };
export type Prefs = { early: boolean; friPm: boolean; dayOff: number | null; late: boolean; compact: boolean };
export const NO_PREFS: Prefs = { early: false, friPm: false, dayOff: null, late: false, compact: false };

export type Pick = { code: string; section: number };
export type Costs = { early: number; friPm: number; dayOff: number; late: number; days: number; gapMins: number };
export type Option = { picks: Pick[]; left: string[]; costs: Costs; score: number };
export type BuildResult = { options: Option[]; total: number; capped: boolean; blocked: [string, string][] };

const EARLY = 9 * 60 + 30; // before slot 1 (9:30): the 8:30 slots
const FRI_PM = 13 * 60;
const LATE = 17 * 60;

const clash = (a: PlacedSession[], b: PlacedSession[]) => a.some((x) => b.some((y) => x.day === y.day && x.start < y.end && y.start < x.end));

export function costsOf(sessions: PlacedSession[]): Costs {
  const byDay = new Map<number, PlacedSession[]>();
  for (const s of sessions) byDay.set(s.day, [...(byDay.get(s.day) ?? []), s]);
  let gapMins = 0;
  for (const list of byDay.values()) {
    list.sort((a, b) => a.start - b.start);
    for (let i = 1; i < list.length; i++) gapMins += Math.max(0, list[i].start - list[i - 1].end - 10);
  }
  return {
    early: sessions.filter((s) => s.start < EARLY).length,
    friPm: sessions.filter((s) => s.day === 4 && s.end > FRI_PM).length,
    dayOff: 0,
    late: sessions.filter((s) => s.end > LATE).length,
    days: byDay.size,
    gapMins,
  };
}

function score(c: Costs, left: number, prefs: Prefs) {
  return (
    left * 100 +
    (prefs.early ? c.early * 6 : 0) +
    (prefs.friPm ? c.friPm * 6 : 0) +
    (prefs.dayOff != null ? c.dayOff * 8 : 0) +
    (prefs.late ? c.late * 4 : 0) +
    (prefs.compact ? c.days * 3 + c.gapMins / 60 : c.gapMins / 600)
  );
}

export function buildOptions(items: BuildItem[], prefs: Prefs, keep = 30, maxLeaves = 60000): BuildResult {
  const cand = items.map((it) => {
    const all = it.course.sections.map((s, i) => ({ i, ses: sectionSessions(s) }));
    const secs = it.role === "fixed" ? all.filter((x) => x.i === it.section) : all;
    return { ...it, secs: secs.length ? secs : [{ i: 0, ses: [] as PlacedSession[] }] };
  });
  const order = [...cand].sort((a, b) => {
    const rank = (r: Role) => (r === "fixed" ? 0 : r === "must" ? 1 : 2);
    return rank(a.role) - rank(b.role) || a.secs.length - b.secs.length;
  });

  // pairs of required courses that clash whichever sections are chosen
  const req = order.filter((x) => x.role !== "maybe");
  const blocked: [string, string][] = [];
  for (let a = 0; a < req.length; a++)
    for (let b = a + 1; b < req.length; b++)
      if (req[a].secs.every((x) => req[b].secs.every((y) => clash(x.ses, y.ses)))) blocked.push([req[a].code, req[b].code]);
  if (blocked.length) return { options: [], total: 0, capped: false, blocked };

  let found: Option[] = [];
  let total = 0;
  let leaves = 0;
  const chosen: { code: string; section: number; ses: PlacedSession[] }[] = [];
  const left: string[] = [];

  const walk = (k: number) => {
    if (leaves >= maxLeaves) return;
    if (k === order.length) {
      leaves++;
      total++;
      const ses = chosen.flatMap((c) => c.ses);
      const costs = costsOf(ses);
      if (prefs.dayOff != null) costs.dayOff = ses.filter((s) => s.day === prefs.dayOff).length;
      found.push({ picks: chosen.map((c) => ({ code: c.code, section: c.section })), left: [...left], costs, score: score(costs, left.length, prefs) });
      if (found.length > keep * 40) {
        found.sort((a, b) => a.score - b.score);
        found = found.slice(0, keep);
      }
      return;
    }
    const it = order[k];
    for (const s of it.secs) {
      if (chosen.some((c) => clash(c.ses, s.ses))) continue;
      chosen.push({ code: it.code, section: s.i, ses: s.ses });
      walk(k + 1);
      chosen.pop();
    }
    if (it.role === "maybe") {
      left.push(it.code);
      walk(k + 1);
      left.pop();
    }
  };
  walk(0);
  found.sort((a, b) => a.score - b.score);
  return { options: found.slice(0, keep), total, capped: leaves >= maxLeaves, blocked };
}
