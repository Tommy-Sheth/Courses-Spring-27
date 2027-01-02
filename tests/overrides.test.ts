/** Manual overrides: sanitising, merging over ASC's data, clashes, staleness. Run with `npm test`. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { index } from "../lib/data";
import { cleanStore, mergeCourse, normCode, ovSectionFrom, sectionsSig, withOverrides, type OvCourse, type OvData } from "../lib/overrides";
import { sectionSessions, sectionsClash } from "../lib/slots";

const json = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), "utf8"));
const data = index(json("catalog.json"), json("grades.json"), json("prereg.json"), json("minors.json"), json("changes.json"));
const asc = data.courses.find((c) => c.sections.length && c.sections[0].meetings?.length)!;
const mk = (p: Partial<OvCourse> & Pick<OvCourse, "code" | "kind">): OvCourse => ({ sections: null, updated: "2027-01-02", ...p });

test("no overrides returns the very same Data object", () => {
  assert.equal(withOverrides(data, {}), data);
});

test("codes are tidied the way ASC writes them", () => {
  assert.equal(normCode("cs213"), "CS 213");
  assert.equal(normCode("  ma  214 "), "MA 214");
  assert.equal(normCode("ME119A"), "ME 119A");
});

test("junk in storage is dropped, good entries are kept and cleaned", () => {
  const good = { code: "xx 901", kind: "add", name: "  My <b>tutorial</b> ", sections: [{ instructors: ["A B"], meetings: [{ day: "Mon", start: "9:30", end: "10:25", venue: "LH 101" }] }], updated: "x" };
  const store = cleanStore([
    good,
    { code: "bad", kind: "add", sections: [] }, // add with no sections
    { code: "AB 1", kind: "edit" }, // code too short to be real? only length, so checked below
    { code: "CS 101", kind: "nope" },
    null,
    "str",
    { code: "YY 902", kind: "add", sections: [{ instructors: [], meetings: [{ day: "Sun", start: "9:00", end: "10:00" }, { day: "Mon", start: "11:00", end: "10:00" }, { day: "Tue", start: "25:00", end: "26:00" }] }] },
  ]);
  assert.ok(store["XX 901"]);
  assert.equal(store["XX 901"].name, "My <b>tutorial</b>"); // stored as text; React escapes it on render
  assert.equal(store["XX 901"].sections![0].meetings[0].start, "9:30");
  assert.equal(store["BAD"], undefined);
  assert.equal(store["CS 101"], undefined);
  // every meeting of YY 902 is invalid, so the section survives with none
  assert.equal(store["YY 902"].sections![0].meetings.length, 0);
  assert.equal(cleanStore("garbage" as unknown)["x"], undefined);
});

test("an edit changes only what was set and ignores ASC for that field", () => {
  const sec = ovSectionFrom(asc.sections[0]);
  sec.meetings[0].venue = "Hand-typed hall";
  const d = withOverrides(data, { [asc.code]: mk({ code: asc.code, kind: "edit", name: "Renamed", credits: 9, note: "moved rooms", sections: [sec], baseSig: sectionsSig(asc.sections) }) }) as OvData;
  const c = d.byCode.get(asc.code)!;
  assert.equal(c.name, "Renamed");
  assert.equal(c.credits, 9);
  assert.equal(c.local, "edited");
  assert.equal(c.myNote, "moved rooms");
  assert.equal(c.dept, asc.dept);
  assert.equal(sectionSessions(c.sections[0])[0].venue, "Hand-typed hall");
  assert.equal(c.sections.length, 1);
  assert.deepEqual(c.restrictions, asc.restrictions); // eligibility data stays ASC's
  assert.equal(d.ascByCode.get(asc.code)!.name, asc.name); // the original is still reachable
  assert.equal(d.ovInfo.stale.length, 0);
  // everything else is untouched and the courses count is unchanged
  assert.equal(d.courses.length, data.courses.length);
  assert.equal(data.byCode.get(asc.code)!.local, undefined); // base data was not mutated
});

test("an edit with sections: null keeps ASC's schedule", () => {
  const d = withOverrides(data, { [asc.code]: mk({ code: asc.code, kind: "edit", name: "Only a new name" }) }) as OvData;
  assert.deepEqual(d.byCode.get(asc.code)!.sections, asc.sections);
});

test("an added tutorial appears, gets a department, and clashes like any course", () => {
  const sec = ovSectionFrom(asc.sections[0]);
  const store = { "ZZ 999": mk({ code: "ZZ 999", kind: "add", name: "My tutorial", credits: 0, type: "Tutorial", sections: [{ ...sec, instructors: [], division: "T1" }] }) };
  const d = withOverrides(data, store) as OvData;
  const c = d.byCode.get("ZZ 999")!;
  assert.equal(c.local, "added");
  assert.equal(c.dept, "My additions");
  assert.equal(d.courses.length, data.courses.length + 1);
  assert.ok(d.depts.includes("My additions"));
  assert.ok(sectionsClash(c.sections[0], asc.sections[0]));
  // never leaks into the lists ASC drives
  assert.equal(d.professors, data.professors);
  assert.equal(d.profileDepts, data.profileDepts);
  assert.equal(d.byCode.get(asc.code), data.byCode.get(asc.code));
});

test("custom times without a known slot still draw, and are labelled Custom", () => {
  const c = mergeCourse(mk({ code: "ZZ 998", kind: "add", sections: [{ instructors: ["Me"], meetings: [{ day: "Fri", start: "18:05", end: "19:00" }] }] }), undefined, "My additions");
  assert.equal(c.sections[0].slotLabel, "Custom");
  assert.deepEqual(c.sections[0].slots, []);
  const ses = sectionSessions(c.sections[0]);
  assert.equal(ses.length, 1);
  assert.equal(ses[0].day, 4);
  assert.equal(ses[0].start, 18 * 60 + 5);
});

test("edits to a course ASC dropped are orphans; adds of a code ASC now lists act as edits", () => {
  const d = withOverrides(data, {
    "ZZ 111": mk({ code: "ZZ 111", kind: "edit", name: "Gone" }),
    [asc.code]: mk({ code: asc.code, kind: "add", name: "Mine now", sections: [{ instructors: [], meetings: [] }] }),
  }) as OvData;
  assert.deepEqual(d.ovInfo.orphans, ["ZZ 111"]);
  assert.equal(d.byCode.has("ZZ 111"), false);
  assert.deepEqual(d.ovInfo.conflicts, [asc.code]);
  assert.equal(d.byCode.get(asc.code)!.local, "edited");
});

test("a changed ASC schedule flags the edit as stale", () => {
  const d = withOverrides(data, { [asc.code]: mk({ code: asc.code, kind: "edit", name: "x", baseSig: "oldsig" }) }) as OvData;
  assert.deepEqual(d.ovInfo.stale, [asc.code]);
});

test("the signature changes when a venue changes", () => {
  const a = sectionsSig(asc.sections);
  const b = sectionsSig(asc.sections.map((s) => ({ ...s, venue: (s.venue ?? "") + "!" })));
  assert.notEqual(a, b);
});
