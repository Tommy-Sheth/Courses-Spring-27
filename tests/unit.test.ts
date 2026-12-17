/**
 * Unit tests on the real site data: eligibility rules, the timetable builder, minor progress,
 * shared plan links, calendar export, and the data checks. Run with `npm test`.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildOptions, NO_PREFS } from "../lib/builder";
import { index } from "../lib/data";
import { buildIcs } from "../lib/export";
import { minorProgress } from "../lib/minors";
import { planFromHash, planToParam } from "../lib/plan";
import { codesIn, courseVerdict, prereqCheck, restrictionCheck } from "../lib/profile";
import type { Course, Profile } from "../lib/types";

const json = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), "utf8"));
const data = index(json("catalog.json"), json("grades.json"), json("prereg.json"), json("minors.json"), json("changes.json"));
const prof = (p: Partial<Profile>): Profile => ({ program: "", dept: "", batch: "", standing: "", cpi: "", done: [], ...p });

test("course codes are picked out of pasted text, roll numbers are not", () => {
  assert.deepEqual(codesIn("Roll 24B9999 CS 101 cs213 ME119A"), ["CS 101", "CS 213", "ME 119A"]);
});

test("prerequisites: rows split by ';' are alternatives, AND needs all", () => {
  assert.equal(prereqCheck("BB 524; BB 101 OR BB 411", ["BB 101"])?.status, "yes");
  assert.equal(prereqCheck("BB 524; BB 101 OR BB 411", [])?.status, "unknown");
  assert.equal(prereqCheck("AE 223 AND AE 236", ["AE 223"])?.status, "no");
  assert.equal(prereqCheck("AE 223 AND AE 236", ["AE223", "ae 236"])?.status, "yes");
  assert.equal(prereqCheck("Instructor consent", ["CS 101"])?.status, "unknown");
});

test("restrictions: the most specific row decides, ties go to deny", () => {
  const rows = [
    { batch: "ALL", dept: "Computer Science and Engineering", program: "B.Tech.", allow: true, overridable: false },
    { batch: "ALL", dept: "ALL", program: "ALL", allow: false, overridable: false },
  ];
  assert.equal(restrictionCheck(rows, prof({ dept: "Computer Science and Engineering", program: "B.Tech.", batch: "2024" }))?.status, "yes");
  assert.equal(restrictionCheck(rows, prof({ dept: "Electrical Engineering", program: "B.Tech.", batch: "2024" }))?.status, "no");
  assert.equal(restrictionCheck(rows, prof({}))?.status, "unknown");
  const open = [
    { batch: "ALL", dept: "ALL", program: "ALL", allow: true, overridable: false },
    { batch: "ALL", dept: "ALL", program: "B.Tech.", allow: false, overridable: false },
  ];
  assert.equal(restrictionCheck(open, prof({ program: "B.Tech." }))?.status, "no");
  assert.equal(restrictionCheck(open, prof({ program: "M.Sc." }))?.status, "yes");
});

test("a course closed to regular registration can be open through the Minor round", () => {
  const v = courseVerdict("CS 218", data, prof({ program: "B.Tech.", dept: "Electrical Engineering", batch: "2024", standing: "3", cpi: "8", done: ["CS 213"] }));
  assert.equal(v.status, "yes");
  assert.match(v.note ?? "", /Minor round/);
});

/* ---------- timetable builder */
const course = (code: string, sections: string[][]): Course =>
  ({ code, name: code, dept: "Test", sections: sections.map((slots) => ({ instructors: [], slots })) }) as unknown as Course;

test("builder: required courses that clash in every section are reported", () => {
  const r = buildOptions(
    [
      { code: "A", course: course("A", [["2A", "2B", "2C"]]), role: "must", section: 0 },
      { code: "B", course: course("B", [["2A", "2B", "2C"]]), role: "must", section: 0 },
    ],
    NO_PREFS,
  );
  assert.deepEqual(r.blocked, [["A", "B"]]);
  assert.equal(r.options.length, 0);
});

test("builder: picks the section that fits, keeps fixed sections, fits maybes when possible", () => {
  const items = [
    { code: "A", course: course("A", [["2A", "2B", "2C"], ["3A", "3B", "3C"]]), role: "must" as const, section: 0 },
    { code: "B", course: course("B", [["2A", "2B", "2C"]]), role: "fixed" as const, section: 0 },
    { code: "C", course: course("C", [["3A", "3B", "3C"]]), role: "maybe" as const, section: 0 },
  ];
  const r = buildOptions(items, NO_PREFS);
  // A must avoid slot 2 (B is fixed there), so A takes slot 3 and C can't fit
  assert.equal(r.total, 1);
  assert.deepEqual(r.options[0].picks.find((p) => p.code === "A"), { code: "A", section: 1 });
  assert.deepEqual(r.options[0].left, ["C"]);
});

test("builder: preferences rank options without hiding any", () => {
  const items = [{ code: "A", course: course("A", [["4A", "4B"], ["2A", "2B", "2C"]]), role: "must" as const, section: 0 }];
  const plain = buildOptions(items, NO_PREFS);
  const early = buildOptions(items, { ...NO_PREFS, early: true });
  assert.equal(plain.total, 2);
  assert.equal(early.total, 2);
  assert.equal(early.options[0].picks[0].section, 1);
  assert.equal(early.options[1].costs.early, 2);
});

/* ---------- minors */
test("minor data: every minor has baskets, valid codes and a source", () => {
  assert.equal(data.minors?.minors.length, 21);
  for (const m of data.minors!.minors) {
    assert.ok(m.baskets.length, m.id);
    assert.ok(m.sources.length, m.id);
    assert.ok(m.guide === false || m.doc, `${m.id} has its SSS document`);
    for (const b of m.baskets) for (const it of b.items) for (const c of it.codes) assert.match(c, /^[A-Z]{2,4} \d{3,4}$/);
  }
  // IEOR and IDC minors are not offered
  assert.ok(!data.minors!.minors.some((m) => /IEOR|Industrial Engineering|IDC|Design/.test(m.name)));
  // a department page decides over the SSS guide: Energy electives are 600 level and up
  const energy = data.minors!.minors.find((m) => m.id === "energy")!;
  for (const it of energy.baskets.find((b) => b.id === "el")!.items) assert.ok(Number(it.codes[0].split(" ")[1]) >= 600, it.codes[0]);
  assert.ok(energy.disagree?.length);
});

test("descriptions: only for the course ASC named, with ASC's octal punctuation fixed", async () => {
  const { fixOctal, fixLost } = await import("../scripts/descriptions.mjs");
  assert.equal(fixLost("Poisson\uFFFDs ratio"), "Poisson’s ratio");
  assert.equal(fixLost("follows: \uFFFD Loads \uFFFD Failure"), "follows: – Loads – Failure");
  assert.equal(fixLost("to\uFFFDUAS"), "to UAS");
  assert.equal(fixOctal("Bernoulli302222s equation"), "Bernoulli’s equation");
  assert.equal(fixOctal("pages 8330222684"), "pages 83–84");
  assert.equal(fixOctal("Caf303251"), "Café");
  assert.equal(fixOctal("ISBN 9788131501900"), "ISBN 9788131501900");
});

test("minor progress: done, planned, one-of rule and waivers", () => {
  const cse = data.minors!.minors.find((m) => m.id === "cse")!;
  const p = minorProgress(cse, data, ["CS 213", "DS 303"], ["CS 218", "CS 419"]);
  assert.deepEqual(p.done.sort(), ["CS 213", "DS 303"]);
  assert.deepEqual(p.planned.sort(), ["CS 218", "CS 419"]);
  assert.ok(p.warnings.some((w) => /Only one of/.test(w)));
  const aids = data.minors!.minors.find((m) => m.id === "aids")!;
  const w = minorProgress(aids, data, ["CS 419"], []);
  assert.equal(w.baskets[0].rows.find((r) => r.code === "DS 303")?.state, "waived");
});

/* ---------- plan links and calendar */
test("shared plan links keep sections and roles, nothing else", () => {
  const plan = [
    { code: "CS 213", section: 1, role: "fixed" as const },
    { code: "MA 214", section: 0 },
    { code: "HS 301", section: 2, role: "maybe" as const },
  ];
  const back = planFromHash(`#/planner?p=${planToParam(plan)}`);
  assert.deepEqual(back, plan);
});

test("calendar export: weekly events with folded lines", () => {
  const ics = buildIcs(
    [{ code: "CS 213", name: "Data Structures and Algorithms, a very long course name that needs folding in the file", color: "#000", sessions: [{ day: 0, start: 570, end: 625, slot: "1A", venue: "LH 101" }], instructors: ["A Prof"], slot: "1" }],
    "2027-01-04",
    "2027-04-30",
    "Spring 2027",
  );
  assert.match(ics, /DTSTART;TZID=Asia\/Kolkata:20270104T093000/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;UNTIL=20270430T182959Z/);
  for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, line);
});
