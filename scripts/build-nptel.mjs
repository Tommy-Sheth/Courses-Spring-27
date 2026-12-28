#!/usr/bin/env node
/**
 * build-nptel.mjs: NPTEL's published course list (.xlsx) + data/source/nptel.json → public/data/nptel.json
 *
 *   npm run build:nptel            reads data/asc/nptel-courses.xlsx
 *   npm run build:nptel -- <file>  reads another copy of the list
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import XLSXModule from "xlsx";

const XLSX = XLSXModule.readFile ? XLSXModule : XLSXModule.default;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const clean = (v) => String(v ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
const lines = (v) => String(v ?? "").split("\n").map(clean).filter(Boolean);

/** NPTEL's discipline column is free text; these group it for filtering. A course can be in several. */
const GROUPS = [
  ["Aerospace", /aerospace|aviation|uav/i],
  ["Agriculture and food", /agricultur|food/i],
  ["Architecture, planning and design", /architect|planning|design(?! and analysis)|urban/i],
  ["Biology and biotechnology", /bio(?!graph)|medic|pharma|dental|health|life sciences/i],
  ["Chemical", /chemical|petroleum|polymer|pipeline/i],
  ["Chemistry", /chemistry/i],
  ["Civil", /civil|structural engineering|transport/i],
  ["Computer science and data", /computer|data|computing|information system|artificial|robotics/i],
  ["Earth and environment", /earth|environment|geo|ocean|atmospher|water|mining|mineral/i],
  ["Economics and finance", /econom|finance|actuar/i],
  ["Electrical and electronics", /electr|communication engineering|power system|vlsi|signal|instrument/i],
  ["Energy", /energy|power system/i],
  ["Humanities and social sciences", /humanities|social|sociology|psycholog|english|language|philosophy|indian knowledge/i],
  ["Law", /\blaw\b/i],
  ["Management", /management|marketing|business|entrepreneur/i],
  ["Mathematics and statistics", /mathemati|statistic/i],
  ["Mechanical and industrial", /mechanic|industrial|manufactur|production|automobile/i],
  ["Metallurgy and materials", /metallurg|material|nano/i],
  ["Physics", /physics|physical/i],
  ["Textile", /textile/i],
];
const groupsOf = (s) => {
  const g = GROUPS.filter(([, re]) => re.test(s)).map(([n]) => n);
  return g.length ? g : ["Other and multidisciplinary"];
};

const day = (v) => (v instanceof Date && !isNaN(+v) ? new Date(v.getTime() + 12 * 3600e3).toISOString().slice(0, 10) : "");
/** Some cells hold a full link followed by a second bare course number; keep the link. */
const url = (v) => {
  const s = clean(v).split(" ")[0];
  return /^https:\/\/(onlinecourses(-archive)?\.nptel\.ac\.in|nptel\.ac\.in)\/[^\s"<>]*$/.test(s) ? s : "";
};

const input = path.resolve(process.argv[2] ?? path.join(ROOT, "data/asc/nptel-courses.xlsx"));
const wb = XLSX.readFile(input, { cellDates: true });
const rows = XLSX.utils.sheet_to_json(wb.Sheets["Course list"] ?? wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" });
const h = rows.findIndex((r) => r.some((c) => clean(c) === "Course ID"));
if (h < 0) throw new Error("No 'Course ID' header row in the sheet");
const head = rows[h].map(clean);
const col = (name) => {
  const i = head.indexOf(name);
  if (i < 0) throw new Error(`Column "${name}" is missing`);
  return i;
};
const C = Object.fromEntries(
  Object.entries({ join: "Click here to Join the course", id: "Course ID", disc: "Discipline", name: "Course Name", sme: "SME Name", inst: "Institute", coord: "Coordinating Institute", duration: "Duration", type: "Type", start: "Start date", end: "End date", exam: "Exam date", enrolBy: "Enrollment End date", examRegBy: "Exam Registration End date", level: "UG/PG", core: "Core/Elective", domain: "Applicable NPTEL Domain", old: "Old course URL", page: "NPTEL URL" }).map(([k, v]) => [k, col(v)]),
);

const courses = rows
  .slice(h + 1)
  .filter((r) => /^noc\d\d-[a-z]+\d+$/i.test(clean(r[C.id])))
  .map((r) => {
    const get = (k) => r[C[k]];
    const weeks = clean(get("duration"));
    const domain = clean(get("domain"));
    return {
      id: clean(get("id")),
      name: clean(get("name")),
      discipline: lines(get("disc")).join(", ").replace(/,\s*,/g, ","),
      groups: groupsOf(clean(get("disc"))),
      sme: clean(get("sme")),
      institutes: lines(get("inst")),
      weeks: /^\d+ Weeks$/.test(weeks) ? Number.parseInt(weeks, 10) : weeks,
      type: clean(get("type")),
      start: day(get("start")),
      end: day(get("end")),
      exam: day(get("exam")),
      enrolBy: day(get("enrolBy")),
      examRegBy: day(get("examRegBy")),
      level: clean(get("level")),
      core: clean(get("core")).replace("ELective", "Elective"),
      ...(domain && domain !== "None" ? { domain } : {}),
      join: url(get("join")),
      ...(url(get("old")) ? { old: url(get("old")) } : {}),
      ...(url(get("page")) ? { page: url(get("page")) } : {}),
    };
  });
if (!courses.length) throw new Error("No courses found");
if (new Set(courses.map((c) => c.id)).size !== courses.length) throw new Error("Duplicate course IDs");

const info = JSON.parse(await fs.readFile(path.join(ROOT, "data/source/nptel.json"), "utf-8"));
await fs.writeFile(path.join(ROOT, "public/data/nptel.json"), JSON.stringify({ ...info, courses }));
console.log(`nptel: ${courses.length} courses, ${info.events.length} dates`);
const { checkPrivacy } = await import("./check-privacy.mjs");
await checkPrivacy(path.join(ROOT, "public/data"));
