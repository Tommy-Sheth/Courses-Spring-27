#!/usr/bin/env node
/**
 * check-privacy.mjs — refuses to keep site data that could identify a student.
 *
 * Fails (exit 1) if any file in public/data contains something that looks like a roll number,
 * an email address or a phone number, or a grade distribution for a class with fewer than
 * MIN_CLASS students. Runs at the end of `npm run build:data` and in the deploy workflow.
 *
 *   node scripts/check-privacy.mjs [folder]
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PATTERNS = {
  "roll number": /\b(?:1\d|2\d)[BDMIPHT]\d{4}\b/g,
  "9-digit id": /(?<!\d)\d{9}(?!\d)/g,
  email: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  "phone number": /(?<![\d.])(?:\+91[- ]?)?[6-9]\d{9}(?![\d.])/g,
};
/** Known-safe text that would otherwise match: the tab id in the public C-MInDS elective list link. */
const SAFE = ["gid=919865869"];
/**
 * Course reading lists quote web addresses and ISBNs, whose long numbers look like IDs or phone numbers.
 * In descriptions.json only, those two are set aside before scanning; everything else is checked as usual.
 */
const BIBLIOGRAPHY = [/\bhttps?:\/\/\S+/g, /\bwww\.\S+/g, /\b(?:ISBN|EAN)(?:-1[03])?[:\s]*[\dX][\d\sX-]{8,20}/gi];
/** NPTEL's lecture pages are addressed by a 9-digit course number. In nptel.json only, those links are set aside. */
const NPTEL_PAGES = /https:\/\/nptel\.ac\.in\/courses\/\d{9}\b/g;
const LETTERS = ["AP", "AA", "AB", "BB", "BC", "CC", "CD", "DD", "FR", "FF"];

export async function checkPrivacy(dir) {
  const problems = [];
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".json"));
  for (const f of files) {
    const text = await fs.readFile(path.join(dir, f), "utf-8");
    let scan = SAFE.reduce((t, safe) => t.split(safe).join(""), text);
    if (f === "descriptions.json") scan = BIBLIOGRAPHY.reduce((t, re) => t.replace(re, " "), scan);
    if (f === "nptel.json") scan = scan.replace(NPTEL_PAGES, " ");
    for (const [what, re] of Object.entries(PATTERNS)) {
      const hits = [...new Set(scan.match(re) ?? [])];
      if (hits.length) problems.push(`${f}: ${hits.length} ${what}(s), e.g. ${hits.slice(0, 3).join(", ")}`);
    }
    if (f === "grades.json") {
      const g = JSON.parse(text);
      const min = g.meta?.minClass ?? 5;
      const small = g.offerings.filter((o) => {
        const total = Object.values(o.counts).reduce((s, n) => s + n, 0);
        const letters = LETTERS.reduce((s, k) => s + (o.counts[k] ?? 0), 0);
        return total > 0 && (total < min || (letters > 0 && letters < min));
      });
      if (small.length) problems.push(`grades.json: ${small.length} classes under ${min} students still have grade counts (e.g. ${small[0].code} ${small[0].semester})`);
    }
  }
  if (problems.length) {
    throw new Error(`Privacy check failed. Nothing is safe to publish until these are gone:\n  ${problems.join("\n  ")}`);
  }
  console.log(`privacy check: ${files.join(", ")} contain no roll numbers, ID numbers, emails, phone numbers or small-class grades`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  checkPrivacy(path.resolve(process.argv[2] ?? path.join(root, "public/data"))).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
