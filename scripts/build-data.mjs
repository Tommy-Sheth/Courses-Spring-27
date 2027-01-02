#!/usr/bin/env node
/**
 * build-data.mjs — turns the ASC bundle into the two files the site loads.
 *
 *   input   data/asc/asc-courses-bundle.json   (made by scripts/scrape-asc.browser.js)
 *           data/asc/prereg-portal.json        (optional, made by scripts/scrape-prereg.browser.js)
 *           data/asc/credits.json              (optional: { "CS213": "6", … })
 *           data/asc/course-details.json       (optional: syllabus pages, if the bundle has none of its own)
 *           data/source/Prerequisite.xlsx      (optional: prerequisites, equivalents, consent)
 *   output  public/data/catalog.json           running courses for the planning semester
 *           public/data/grades.json            grading statistics, one entry per course × semester
 *           public/data/prereg.json            pre-registration rounds, seats and eligibility rules
 *           public/data/minors.json            minor baskets from data/source/minors.json, checked (scripts/minors.mjs)
 *           public/data/changes.json           what changed since the previous refresh of the ASC data
 *           public/data/descriptions.json      course descriptions from ASC's syllabus pages (scripts/descriptions.mjs)
 *
 *   Privacy: grade counts of classes with fewer than MIN_CLASS students are left out (they would show
 *   individual students' grades), and scripts/check-privacy.mjs runs on the output before it is kept.
 *
 *   npm run build:data
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import XLSXModule from "xlsx";

const XLSX = XLSXModule.readFile ? XLSXModule : XLSXModule.default;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const P = {
  bundle: path.join(ROOT, "data/asc/asc-courses-bundle.json"),
  portal: path.join(ROOT, "data/asc/prereg-portal.json"),
  credits: path.join(ROOT, "data/asc/credits.json"),
  // quick refresh: only the running-courses part of the scrape (see README, "Refreshing the data")
  current: path.join(ROOT, "data/asc/current.json"),
  prereq: path.join(ROOT, "data/source/Prerequisite.xlsx"),
  out: path.join(ROOT, "public/data"),
};

const clean = (v) => String(v ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
const prettyCode = (c) => {
  const s = clean(c).toUpperCase();
  const m = s.replace(/\s+/g, "").match(/^([A-Z]{2,4})(\d{2,4}[A-Z]?)$/);
  return m ? `${m[1]} ${m[2]}` : s;
};
const SEM = { 1: "Autumn", 2: "Spring", 3: "Summer" };
/** Smallest class whose grade distribution is published. */
const MIN_CLASS = 5;
const LETTERS = ["AP", "AA", "AB", "BB", "BC", "CC", "CD", "DD", "FR", "FF"];
const semLabel = (key) => {
  const [y, s] = key.split("-").map(Number);
  return `${SEM[s] ?? "Term " + s} ${s === 1 ? y : y + 1}`;
};

/**
 * ASC prefixes each name with a role letter and often writes the names back to back:
 * "A - Rohit GuptaI - Rohit Nanavati" → ["Rohit Gupta", "Rohit Nanavati"]. Older pages use commas.
 */
function instructors(raw) {
  return clean(raw)
    .replace(/([a-z.)\]])\s?([A-Z]) - /g, "$1\n$2 - ")
    .split(/\s*,\s*(?=[A-Z]{1,3}\s*-\s)|\n/)
    .map((s) => s.replace(/^(?:[A-Z]{1,3}\s*-\s*)+/, "").replace(/^(prof\.?|dr\.?)\s+/i, "").trim())
    .filter((s) => s.length > 1 && !/^(tba|na|-)$/i.test(s));
}

const MEETING = /(Mon|Tue|Wed|Thu|Fri|Sat) (\S+) (\d\d:\d\d) (\d\d:\d\d)(?: @(.*?))?(?=,(?:Mon|Tue|Wed|Thu|Fri|Sat) |$)/g;
function meetings(str) {
  const out = [];
  for (const m of String(str ?? "").matchAll(MEETING)) out.push({ day: m[1], slot: m[2], start: m[3], end: m[4], ...(clean(m[5]).replace(/^[^:]*:\s*/, "") ? { venue: clean(m[5]).replace(/^[^:]*:\s*/, "") } : {}) });
  return out;
}
const slotsFromLabel = (label) => {
  if (/^\d{1,2}$/.test(label)) return [`${label}A`, `${label}B`, ...(["1", "2", "3", "12"].includes(label) ? [`${label}C`] : [])];
  if (/^(L[1-6X]|X[1-3ABE])$/.test(label)) return [label];
  return [];
};
const slotOrder = (s) => {
  const m = s.match(/^(\d+)([A-C])$/);
  return m ? Number(m[1]) * 10 + m[2].charCodeAt(0) : s.startsWith("L") ? 500 + s.charCodeAt(1) : 600 + s.charCodeAt(1);
};

function readPrereqSheet(file) {
  const wb = XLSX.readFile(file);
  const grid = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" });
  const head = grid[0].map((h) => clean(h).toLowerCase());
  const col = (n) => head.indexOf(n.toLowerCase());
  const C = { code: col("CourseCode"), credit: col("CourseCredit"), type: col("Type"), courses: col("Courses"), consent: col("InstructorConsent"), remark: col("Remark") };
  const map = new Map();
  for (const row of grid.slice(1)) {
    const code = prettyCode(row[C.code]);
    if (!code) continue;
    const rec = map.get(code) ?? { prereq: new Set(), equiv: new Set() };
    const type = clean(row[C.type]).toLowerCase();
    const expr = clean(row[C.courses]).replace(/([A-Za-z]{2,4})\s?(\d{2,4})/g, (_, a, b) => `${a.toUpperCase()} ${b}`);
    if (expr && type.startsWith("prerequis")) rec.prereq.add(expr);
    if (expr && type.startsWith("equivalent")) rec.equiv.add(expr);
    rec.credits ??= Number(row[C.credit]) || null;
    rec.instructorConsent ??= clean(row[C.consent]) || undefined;
    rec.remarks ??= clean(row[C.remark]) || undefined;
    map.set(code, rec);
  }
  return map;
}

// ---- pre-registration portal (course columns only; see scripts/scrape-prereg.browser.js)
const isProgram = (s) => /^(B\.|M\.|Ph\.D|Dual Degree|IDDDP|DDDP|MBA|EMBA|Integrated|Master|Preparatory|Visiting|Early Induction|P\.G\.D)/.test(s);
/** "B.Tech. · Engineering Physics · batch 2024" → { program, dept, batch } (each optional) */
function who(line) {
  const out = {};
  for (const part of line.split(" · ").map((x) => x.trim()).filter(Boolean)) {
    const m = part.match(/^batch (\d{4})$/);
    if (m) out.batch = m[1];
    else if (isProgram(part)) out.program = part;
    else out.dept = part;
  }
  return out;
}
/** High-demand "Who can apply" text → { mode: "all" | "only" | "except", match: [...], section? }[] */
function whoRules(text) {
  const t = String(text).split("\n").map((x) => clean(x)).filter(Boolean);
  const rules = [];
  let cur = null;
  for (const line of t) {
    const m = line.match(/^(?:Section (\S+): )?(Only|Everyone except):?\s*(.*)$/);
    if (line === "Everyone") rules.push((cur = { mode: "all", match: [] }));
    else if (m) {
      cur = { mode: m[2] === "Only" ? "only" : "except", match: [], ...(m[1] ? { section: m[1] } : {}) };
      rules.push(cur);
      if (m[3]) cur.match.push(who(m[3]));
    } else if (cur) cur.match.push(who(line));
  }
  // drop exact duplicates ASC sometimes lists twice
  for (const r of rules) r.match = [...new Map(r.match.map((x) => [JSON.stringify(x), x])).values()];
  return rules.length ? rules : [{ mode: "all", match: [] }];
}
const list = (s) => (s === "All" || s === "ALL" || !s ? [] : s.split(", ").map((x) => x.trim()).filter(Boolean));
function preregFromPortal(portal) {
  const name = (s) => clean(s.replace(/&#8203;|\u200b/g, ""));
  const closes = portal.hd[0]?.[4] ?? portal.closes ?? null;
  const round = portal.round ?? "2026-2";
  const groups = [
    {
      id: "high-demand",
      name: "High-demand courses",
      how: "apply",
      courses: portal.hd.map(([code, n, whoText, seats]) => ({ code: prettyCode(code), name: name(n), seats: Number(seats) || null, who: whoRules(whoText) })),
    },
    ...portal.groups.map(([g, list2]) => ({
      id: g.toLowerCase(),
      name: g,
      how: "rank",
      courses: list2.map(([code, n, seats, rules]) => ({
        code: prettyCode(code),
        name: name(n),
        seats: Number(seats) || null,
        rules: rules.map((r) => {
          const [allow, batch, dept, prog, standing, cpi, gseats] = r.split(" | ");
          const [lo, hi] = cpi.split(/\s*[–-]\s*/).map(Number);
          return { allow: allow === "Allow", batches: list(batch), depts: list(dept), programs: list(prog), standing: list(standing).map(Number), cpi: [lo, hi], seats: Number(gseats) || null };
        }),
      })),
    })),
  ];
  return { meta: { round, semester: semLabel(round), closes }, groups };
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, "utf-8"));
  } catch {
    return fallback;
  }
}

async function main() {
  let b = await readJson(P.bundle, null);
  // Quick refresh: running courses and credits only. Grades, descriptions and pre-registration stay as they are.
  const quick = !b && (await readJson(P.current, null));
  if (quick) b = { version: 1, scraped: quick.scraped, current: quick.current, credits: quick.credits ?? {}, past: {}, grades: {}, prereg: null, details: {} };
  if (!b) throw new Error(`Missing ${path.relative(ROOT, P.bundle)}. Run scripts/scrape-asc.browser.js on ASC and save the download there.`);
  const { dict } = b.current;
  const D = (i) => (i == null ? "" : dict[i] ?? "");

  // ---- planning-semester catalogue
  const courses = new Map();
  for (const [rawCode, c] of Object.entries(b.current.courses)) {
    const code = prettyCode(rawCode);
    const restrictions = (c.r ? c.r.split(";") : []).map((t) => {
      const [batch, dept, prog, allow, over] = t.split("|");
      return { batch, dept: D(Number(dept)), program: D(Number(prog)), allow: allow === "A", overridable: over === "O" };
    });
    courses.set(code, {
      code,
      name: clean(c.n),
      dept: D(c.dn) || D(c.p),
      credits: null,
      ...(c.ct ? { type: c.ct } : {}),
      ...(D(c.cat) ? { category: D(c.cat) } : {}),
      sections: [],
      ...(restrictions.length ? { restrictions } : {}),
    });
  }
  for (const [rawCode, ins, label, mstr, div, lim, , venue] of b.current.secs) {
    const course = courses.get(prettyCode(rawCode));
    if (!course) continue;
    const ms = meetings(mstr);
    const slots = [...new Set(ms.length ? ms.map((m) => m.slot) : slotsFromLabel(label))].sort((a, x) => slotOrder(a) - slotOrder(x));
    const sec = {
      instructors: instructors(ins),
      slots,
      ...(label ? { slotLabel: label } : {}),
      ...(ms.length ? { meetings: ms } : {}),
      ...(div ? { division: div } : {}),
      ...(Number(lim) ? { limit: Number(lim) } : {}),
      ...(clean(venue) ? { venue: clean(venue) } : {}),
    };
    // identical sections (same people, slots and division) appear twice for lecture+lab listings; keep one
    const key = (s) => JSON.stringify([s.instructors, s.slots, s.division ?? "", s.meetings?.map((m) => m.day + m.start) ?? []]);
    if (!course.sections.some((s) => key(s) === key(sec))) course.sections.push(sec);
  }

  // ---- pre-registration: the portal's rounds when we have them, else the older criteria page
  const portal = await readJson(P.portal, null);
  const prereg = portal ? preregFromPortal(portal) : null;
  if (!prereg) {
    for (const p of b.prereg?.courses ?? []) {
      const c = courses.get(prettyCode(p.code));
      if (c) c.prereg = { category: p.category, maxCourse: p.maxCourse, rules: p.rules };
    }
  }

  // ---- prerequisites sheet, then credits from ASC (ASC wins)
  let matched = 0;
  try {
    const sheet = readPrereqSheet(P.prereq);
    for (const c of courses.values()) {
      const r = sheet.get(c.code);
      if (!r) continue;
      matched++;
      if (r.credits) c.credits = r.credits;
      if (r.prereq.size) c.prerequisites = [...r.prereq].join("; ");
      if (r.equiv.size) c.equivalents = [...r.equiv].join("; ");
      if (r.instructorConsent) c.instructorConsent = r.instructorConsent;
      if (r.remarks) c.remarks = r.remarks;
    }
  } catch (e) {
    console.log("Prerequisite sheet skipped:", e.message);
  }
  const previous = await readJson(path.join(P.out, "catalog.json"), null);
  if (quick && previous) for (const o of previous.courses) if (o.credits && courses.has(o.code) && !courses.get(o.code).credits) courses.get(o.code).credits = o.credits;
  const credits = { ...(await readJson(P.credits, {})), ...(b.credits ?? {}) };
  for (const [code, cr] of Object.entries(credits)) {
    const c = courses.get(prettyCode(code));
    if (c && Number(cr)) c.credits = Number(cr);
  }
  // ---- descriptions from ASC's syllabus pages; their credit totals fill courses that still have none
  const { buildDescriptions } = await import("./descriptions.mjs");
  const desc = quick ? { notes: [], credits: new Map(), data: null } : await buildDescriptions({ root: ROOT, catalog: { courses: [...courses.values()] }, bundle: b });
  for (const n of desc.notes) console.log("  " + n);
  let filled = 0;
  for (const c of courses.values()) {
    if (!c.credits && desc.credits.has(c.code)) {
      c.credits = desc.credits.get(c.code);
      filled++;
    }
  }
  if (filled) console.log(`  credits: ${filled} courses took their credits from ASC's syllabus page`);

  // ---- grading statistics
  const offerings = [];
  let hidden = 0;
  const keptGrades = quick ? await readJson(path.join(P.out, "grades.json"), null) : null;
  if (keptGrades) offerings.push(...keptGrades.offerings);
  for (const [semKey, byCode] of Object.entries(b.grades)) {
    for (const [rawCode, counts] of Object.entries(byCode)) {
      const info = b.past[semKey]?.[rawCode];
      const total = Object.values(counts).reduce((s, n) => s + n, 0);
      const letters = LETTERS.reduce((s, g) => s + (counts[g] ?? 0), 0);
      const small = total < MIN_CLASS || (letters > 0 && letters < MIN_CLASS);
      if (small) hidden++;
      offerings.push({
        code: prettyCode(rawCode),
        ...(info?.[0] ? { name: clean(info[0]) } : {}),
        semester: semLabel(semKey),
        semKey,
        instructors: [...new Set((info?.[1] ?? []).flatMap(instructors))],
        // a class this small would reveal individual grades: keep that it ran and who taught it, not the counts
        counts: small ? {} : counts,
        ...(small ? { small: true } : {}),
      });
    }
  }
  offerings.sort((a, x) => a.code.localeCompare(x.code, "en", { numeric: true }) || x.semKey.localeCompare(a.semKey));
  const semKeys = [...new Set(offerings.map((o) => o.semKey))].sort().reverse();
  if (keptGrades) console.log(`quick refresh: grading statistics (${semKeys.length} semesters), descriptions and pre-registration kept as they were`);

  const list = [...courses.values()].sort((a, x) => a.code.localeCompare(x.code, "en", { numeric: true }));
  const updated = b.scraped.slice(0, 10);
  const meta = {
    semester: semLabel(`${b.current.year}-${b.current.semester}`),
    updated,
    sources: ["Running Courses", "Grading Statistics", "Pre-registration criteria", "Course Information", ...(desc.data ? ["Course Syllabus"] : []), ...(matched ? ["prerequisite sheet"] : [])],
    preregSemester: prereg ? prereg.meta.semester : b.prereg?.semester ? semLabel(b.prereg.semester) : quick ? (await readJson(path.join(P.out, "catalog.json"), null))?.meta.preregSemester ?? null : null,
  };
  await fs.mkdir(P.out, { recursive: true });
  const before = await readJson(path.join(P.out, "catalog.json"), null);
  const preBefore = await readJson(path.join(P.out, "prereg.json"), null);
  const changesFile = path.join(P.out, "changes.json");
  if (!before || before.meta.updated !== meta.updated || !(await readJson(changesFile, null))) {
    const changes = diffData(before, { meta, courses: list }, preBefore, prereg);
    await fs.writeFile(changesFile, JSON.stringify(changes));
    console.log(`changes since ${changes.from ?? "nothing"}: ${changes.added.length} new, ${changes.removed.length} gone, ${changes.changed.length} changed, ${changes.seats.length} seat changes`);
  }
  await fs.writeFile(path.join(P.out, "catalog.json"), JSON.stringify({ meta, courses: list }));
  await fs.writeFile(path.join(P.out, "grades.json"), JSON.stringify({ meta: { updated: keptGrades?.meta.updated ?? updated, semesters: semKeys.map(semLabel), minClass: MIN_CLASS }, offerings }));
  if (prereg) {
    prereg.meta.updated = portal.updated ?? updated;
    await fs.writeFile(path.join(P.out, "prereg.json"), JSON.stringify(prereg));
    console.log(`prereg: ${prereg.groups.map((g) => `${g.courses.length} ${g.name}`).join(", ")} (${prereg.meta.semester}, closes ${prereg.meta.closes})`);
  }
  console.log(
    `catalog: ${list.length} courses for ${meta.semester}; ${list.filter((c) => c.credits).length} with credits, ${list.reduce((n, c) => n + c.sections.length, 0)} sections, ${list.filter((c) => c.prereg).length} with pre-registration criteria`,
  );
  console.log(`grades: ${offerings.length} course-semesters across ${semKeys.length} semesters (${semKeys.map(semLabel).join(", ")}); ${hidden} classes under ${MIN_CLASS} students have no counts`);
  const { buildMinors } = await import("./minors.mjs");
  const minors = await buildMinors({ catalog: { courses: list }, prereg });
  for (const n of minors.notes) console.log("  minors note:", n);
  if (minors.errors.length) throw new Error(`minors.json has problems:\n  ${minors.errors.join("\n  ")}`);
  await fs.writeFile(path.join(P.out, "minors.json"), JSON.stringify(minors.data));
  console.log(`minors: ${minors.data.minors.length} minors (department pages read ${minors.data.meta.deptChecked}, SSS guide read ${minors.data.meta.checked})`);
  if (desc.data) await fs.writeFile(path.join(P.out, "descriptions.json"), JSON.stringify(desc.data));
  await import("./check-privacy.mjs").then((m) => m.checkPrivacy(P.out));
}

/** What changed between two refreshes: courses added or gone, and per-course changes to what students plan around. */
function diffData(before, after, preBefore, preAfter) {
  const out = { from: before?.meta.updated ?? null, to: after.meta.updated, semester: after.meta.semester, added: [], removed: [], changed: [], seats: [] };
  if (!before || before.meta.semester !== after.meta.semester) return { ...out, from: null };
  const old = new Map(before.courses.map((c) => [c.code, c]));
  const cur = new Map(after.courses.map((c) => [c.code, c]));
  const sec = (c) =>
    c.sections
      .map((s) => `${s.division ? s.division + ": " : ""}${[...s.slots].sort().join(" ")}`)
      .sort()
      .join(" | ");
  const profs = (c) => [...new Set(c.sections.flatMap((s) => s.instructors))].sort().join(", ");
  const venues = (c) => [...new Set(c.sections.map((s) => s.venue).filter(Boolean))].sort().join(", ");
  const limits = (c) => c.sections.map((s) => s.limit ?? "").join(" | ");
  for (const [code, c] of cur) if (!old.has(code)) out.added.push([code, c.name]);
  for (const [code, c] of old) if (!cur.has(code)) out.removed.push([code, c.name]);
  for (const [code, c] of cur) {
    const o = old.get(code);
    if (!o) continue;
    const what = [];
    for (const [field, f] of [["Slot", sec], ["Professors", profs], ["Venue", venues], ["Registration limit", limits], ["Credits", (x) => String(x.credits ?? "")], ["Name", (x) => x.name]]) {
      const a = f(o);
      const b = f(c);
      if (a !== b) what.push([field, a, b]);
    }
    if (what.length) out.changed.push([code, c.name, what]);
  }
  const seats = (p) => new Map((p?.groups ?? []).flatMap((g) => g.courses.map((c) => [`${g.id} ${c.code}`, [g.name, c.code, c.name, c.seats ?? null]])));
  if (preBefore && preAfter && preBefore.meta.round === preAfter.meta.round) {
    const a = seats(preBefore);
    const b = seats(preAfter);
    for (const [k, v] of b) if (a.has(k) && a.get(k)[3] !== v[3]) out.seats.push([v[0], v[1], v[2], a.get(k)[3], v[3]]);
  }
  return out;
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
