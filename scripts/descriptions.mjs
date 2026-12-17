/**
 * descriptions.mjs — course descriptions and references from ASC's Course Syllabus pages.
 *
 *   input   the "details" part of data/asc/asc-courses-bundle.json (scripts/scrape-asc.browser.js, step 5),
 *           or data/asc/course-details.json from an older, separate download
 *           data/asc/course-details-fix.json  optional: corrected entries that replace those above
 *   output  public/data/descriptions.json     { meta, courses: { "CS 213": { d, r, half, updated } } }
 *
 * Each entry is kept only when ASC's syllabus page names the same course as the running-course list,
 * so a description can never be shown on the wrong course. (ASC's syllabus page cuts the code it is
 * given to 6 characters: "AE 6104" turns into "AE 610", a different course. The scraper looks codes up
 * without the space for that reason, and this check catches anything that still slips through.)
 *
 * ASC stores some punctuation as UTF-8 bytes written out in octal with the backslashes lost
 * ("Bernoulli302222s" for "Bernoulli’s", "8330222684" for "83–84"); those are turned back into characters,
 * and characters ASC lost altogether (U+FFFD) are repaired where the context makes them clear.
 */
import fs from "node:fs/promises";
import path from "node:path";

const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\bengg\b\.?/g, "engineering")
    .replace(/[^a-z0-9]/g, "");

/** cp1252 for the C1 range that Windows text puts where Latin-1 has control characters. */
const CP1252 = {
  0x80: "€", 0x82: "‚", 0x83: "ƒ", 0x84: "„", 0x85: "…", 0x86: "†", 0x87: "‡", 0x88: "ˆ", 0x89: "‰",
  0x8a: "Š", 0x8b: "‹", 0x8c: "Œ", 0x8e: "Ž", 0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•",
  0x96: "–", 0x97: "—", 0x98: "˜", 0x99: "™", 0x9a: "š", 0x9b: "›", 0x9c: "œ", 0x9e: "ž", 0x9f: "Ÿ",
};

/** "302226" → "–", "303251" → "é", "342200223" → "–". Only two-byte Latin-1 and three-byte punctuation forms. */
export function fixOctal(text) {
  return String(text ?? "").replace(/(30[23])(2[0-7][0-7])|342(2[0-7][0-7])(2[0-7][0-7])/g, (m, lead, cont, c1, c2) => {
    if (lead) {
      const b = parseInt(cont, 8);
      const cp = lead === "302" ? b : 0xc0 + (b - 0x80);
      if (cp === 0xa0) return " ";
      if (cp >= 0x80 && cp <= 0x9f) return CP1252[cp] ?? "";
      return String.fromCharCode(cp);
    }
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from([0xe2, parseInt(c1, 8), parseInt(c2, 8)]));
    } catch {
      return m;
    }
  });
}

/**
 * Characters ASC lost altogether arrive as U+FFFD. Most are apostrophes ("Poisson�s ratio") or dashes and
 * bullets between spaces; the rest become a space or go.
 */
export function fixLost(text) {
  return String(text ?? "")
    .replace(/(?<=\p{L})\uFFFD(?=s\b)/gu, "’")
    .replace(/(?<=\p{L})\uFFFD(?=[\s,.;:)]|$)/gu, "’")
    .replace(/(^|\s)\uFFFD+(?=\s)/g, "$1–")
    .replace(/(?<=[\p{L}\d])\uFFFD(?=[\p{L}\d])/gu, " ")
    .replace(/\uFFFD/g, "");
}

const tidy = (s) =>
  fixLost(fixOctal(s))
    .replace(/\u200b/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();

async function readJson(file) {
  try {
    return JSON.parse(await fs.readFile(file, "utf-8"));
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}

/**
 * @param {{ root: string, catalog: { courses: { code: string, name: string }[] }, bundle?: { details?: object, scraped?: string } }} opts
 * @returns {Promise<{ data: object | null, credits: Map<string, number>, notes: string[] }>}
 */
export async function buildDescriptions({ root, catalog, bundle }) {
  const base = bundle?.details ? { courses: bundle.details, fetched: bundle.scraped?.slice(0, 10) } : await readJson(path.join(root, "data/asc/course-details.json"));
  if (!base) return { data: null, credits: new Map(), notes: ["no syllabus pages in the ASC bundle: course pages will show no ASC description"] };
  const fix = await readJson(path.join(root, "data/asc/course-details-fix.json"));
  const key = (code) => String(code).replace(/\s+/g, "").toUpperCase();
  const details = new Map([...Object.entries(base.courses), ...Object.entries(fix?.courses ?? {})].map(([k, v]) => [key(k), v]));
  const notes = [];
  const courses = {};
  /** Total credits from the syllabus page, used only where the running-course list has none. */
  const credits = new Map();
  let wrong = 0;
  let missing = 0;
  for (const c of catalog.courses) {
    const x = details.get(key(c.code));
    if (!x || !x.name) {
      missing++;
      continue;
    }
    if (norm(x.name) !== norm(c.name)) {
      wrong++;
      notes.push(`${c.code}: ASC's syllabus page is for "${x.name}", not "${c.name}", so it is left out`);
      continue;
    }
    if (Number(x.credits) > 0) credits.set(c.code, Number(x.credits));
    const d = tidy(x.desc);
    const r = tidy(x.refs);
    if (!d && !r) continue;
    const entry = {};
    if (d) entry.d = d;
    if (r) entry.r = r;
    if (x.half === "Y") entry.half = true;
    if (/^\d{4}-\d{2}-\d{2}$/.test(x.updated ?? "")) entry.updated = x.updated;
    courses[c.code] = entry;
  }
  notes.unshift(
    `descriptions: ${Object.keys(courses).length} of ${catalog.courses.length} running courses have a description or references on ASC` +
      (missing ? `; ${missing} have no syllabus page` : "") +
      (wrong ? `; ${wrong} syllabus pages were for a different course and are left out` : "")
  );
  const fetched = [base.fetched, fix?.fetched].filter(Boolean).sort().pop() ?? null;
  return { data: { meta: { source: "ASC Course Syllabus pages", fetched }, courses }, credits, notes };
}
