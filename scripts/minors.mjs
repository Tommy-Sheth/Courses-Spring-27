/**
 * minors.mjs — reads data/source/minors.json, checks it, and returns the file the site loads (public/data/minors.json).
 *
 * data/source/minors.json is our transcription of each department's own minor page where one exists, with the
 * SSS Minor Info Guide filling in where a department publishes nothing. Each minor lists its sources, and where
 * they disagree, says so in "disagree" (shown on the site).
 *
 * Checks (errors stop the build, notes are printed):
 *   - structure: ids, course codes, basket rules, sources
 *   - against the SSS guide's own text (data/source/minors-src.txt, kept locally): every course code in the
 *     guide is in our data unless we dropped it on purpose ("dropped"), and every code in our data is in the
 *     guide unless it came from a department page or ASC (basket or item "src", or "added"). For minors that
 *     follow the guide, every course name appears there too
 *   - the same course named differently in two minors
 *   - against ASC: courses in ASC's Minor pre-registration round that a minor's own department offers but
 *     its basket doesn't list (shown on the site as "also in ASC's minor round"), and names that differ
 *
 *   node scripts/minors.mjs        prints the report without writing anything
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "data/source/minors.json");
const TEXT = path.join(ROOT, "data/source/minors-src.txt");
const CODE = /^[A-Z]{2,4} \d{3,4}$/;

const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[–—-]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const codesIn = (text) => [...String(text).matchAll(/\b([A-Z]{2,4})\s?(\d{3,4})M?\*?(?![\d])/g)].map((m) => `${m[1]} ${m[2]}`);

async function readJson(p, fallback) {
  try {
    return JSON.parse(await fs.readFile(p, "utf8"));
  } catch (e) {
    if (fallback !== undefined && e.code === "ENOENT") return fallback;
    throw e;
  }
}

/** [code(s), name, extra?] → { codes, name, credits?, when? } */
function item(raw) {
  const [codes, name, extra = {}] = raw;
  return { codes: codes.split(/\s*\/\s*/), name, ...extra };
}

export async function buildMinors({ catalog, prereg } = {}) {
  const src = await readJson(SRC);
  const errors = [];
  const notes = [];
  const minors = src.minors.map((m) => ({ ...m, baskets: m.baskets.map((b) => ({ ...b, items: b.items.map(item) })) }));

  /* structure */
  const ids = new Set();
  for (const m of minors) {
    if (ids.has(m.id)) errors.push(`${m.id}: duplicate id`);
    ids.add(m.id);
    for (const k of ["name", "offeredBy", "credits"]) if (!m[k]) errors.push(`${m.id}: missing ${k}`);
    if (m.guide !== false && !m.doc) errors.push(`${m.id}: missing doc (its SSS document)`);
    if (!m.sources?.length) errors.push(`${m.id}: no sources`);
    for (const s of m.sources ?? []) if (!["dept", "sss", "asc"].includes(s.kind) || !s.name) errors.push(`${m.id}: bad source ${JSON.stringify(s)}`);
    const bids = new Set();
    for (const b of m.baskets) {
      if (bids.has(b.id)) errors.push(`${m.id}/${b.id}: duplicate basket id`);
      bids.add(b.id);
      if (!b.items.length && !b.note && !b.external) errors.push(`${m.id}/${b.id}: empty basket without a note`);
      if (b.min != null && b.max != null && b.min > b.max) errors.push(`${m.id}/${b.id}: min > max`);
      if (b.min != null && b.items.length && b.min > b.items.length) errors.push(`${m.id}/${b.id}: asks for ${b.min} of ${b.items.length}`);
      const seen = new Set();
      for (const it of b.items) {
        for (const c of it.codes) {
          if (!CODE.test(c)) errors.push(`${m.id}/${b.id}: bad code "${c}"`);
          if (seen.has(c)) errors.push(`${m.id}/${b.id}: ${c} listed twice`);
          seen.add(c);
        }
        if (!it.name) errors.push(`${m.id}/${b.id}: ${it.codes.join("/")} has no name`);
        if (it.src && !["dept", "asc"].includes(it.src)) errors.push(`${m.id}/${b.id}: ${it.codes.join("/")} has a bad src`);
      }
    }
    for (const g of m.oneOf ?? []) for (const c of g) if (!m.baskets.some((b) => b.items.some((it) => it.codes.includes(c)))) errors.push(`${m.id}: oneOf code ${c} is in no basket`);
    if (m.courses && m.baskets.every((b) => b.items.length) && m.baskets.reduce((n, b) => n + b.items.length, 0) < m.courses)
      errors.push(`${m.id}: needs ${m.courses} courses but lists fewer`);
  }

  /* against the guide's own text */
  let text = null;
  try {
    text = await fs.readFile(TEXT, "utf8");
  } catch {
    notes.push("minors-src.txt not found: skipped the check against the guide's text");
  }
  if (text) {
    const sections = Object.fromEntries(
      text
        .split(/^=== /m)
        .slice(1)
        .map((s) => {
          const [id, ...rest] = s.split("\n");
          return [id.replace(/ ===$/, "").trim(), rest.join("\n")];
        }),
    );
    for (const m of minors) {
      if (m.guide === false) {
        if (sections[m.id]) errors.push(`${m.id}: marked as not in the guide, but minors-src.txt has it`);
        continue;
      }
      const body = sections[m.id];
      if (!body) {
        errors.push(`${m.id}: no section in minors-src.txt`);
        continue;
      }
      const inText = new Set(codesIn(body));
      const fromElsewhere = new Set([
        ...(m.added ?? []),
        ...m.baskets.flatMap((b) => b.items.filter((it) => b.src || it.src).flatMap((it) => it.codes)),
      ]);
      const ours = new Set([...m.baskets.flatMap((b) => b.items.flatMap((it) => it.codes)), ...(m.mentions ?? [])]);
      const dropped = new Set(m.dropped ?? []);
      for (const c of inText) if (!ours.has(c) && !dropped.has(c)) errors.push(`${m.id}: guide mentions ${c}, our data doesn't (add it, or list it in "dropped")`);
      for (const c of dropped) if (ours.has(c)) errors.push(`${m.id}: ${c} is listed as dropped but is still in a basket`);
      for (const c of dropped) if (!inText.has(c)) errors.push(`${m.id}: ${c} is listed as dropped but the guide doesn't have it`);
      for (const c of ours) if (!inText.has(c) && !fromElsewhere.has(c)) errors.push(`${m.id}: our data has ${c}, the guide doesn't (mark where it came from)`);
      if (m.sources?.[0]?.kind === "sss") {
        const nb = norm(body);
        for (const b of m.baskets) for (const it of b.items) if (it.name && !b.src && !it.src && !nb.includes(norm(it.name))) errors.push(`${m.id}: name "${it.name}" (${it.codes.join("/")}) not found in the guide text`);
      }
    }
    for (const id of Object.keys(sections)) if (!ids.has(id)) errors.push(`minors-src.txt has ${id}, our data doesn't`);
  }

  /* one course, two names */
  const names = new Map();
  for (const m of minors)
    for (const b of m.baskets)
      for (const it of b.items)
        if (it.codes.length === 1 && it.name) {
          const c = it.codes[0];
          const prev = names.get(c);
          if (prev && norm(prev.name) !== norm(it.name)) notes.push(`${c} is "${prev.name}" in ${prev.id} and "${it.name}" in ${m.id}`);
          else if (!prev) names.set(c, { name: it.name, id: m.id });
        }

  /* against ASC */
  const byCode = new Map((catalog?.courses ?? []).map((c) => [c.code, c]));
  const minorRound = prereg?.groups?.find((g) => g.id === "minor")?.courses ?? [];
  for (const m of minors) {
    const listed = new Set(m.baskets.flatMap((b) => b.items.flatMap((it) => it.codes)));
    const pre = new Set(m.prefixes ?? []);
    m.ascExtra = minorRound
      .filter((c) => pre.has(c.code.split(" ")[0]) && !listed.has(c.code))
      .map((c) => [c.code, c.name]);
    if (m.ascExtra.length) notes.push(`${m.id}: in ASC's minor round but not in the basket: ${m.ascExtra.map((x) => x[0]).join(", ")}`);
    for (const b of m.baskets)
      for (const it of b.items)
        for (const c of it.codes) {
          const live = byCode.get(c);
          if (live && it.name && it.codes.length === 1 && norm(live.name) !== norm(it.name)) notes.push(`${m.id}: ${c} is "${it.name}" in our source, "${live.name}" on ASC (the site shows ASC's name)`);
        }
  }
  const mg = minors.find((m) => m.id === "mgmt");
  for (const it of mg?.baskets.find((b) => b.id === "spr")?.items ?? []) {
    const live = byCode.get(it.codes[0]);
    if (live && !live.sections.some((s) => s.slots.some((sl) => /^5[AB]$/.test(sl)))) notes.push(`mgmt: ${it.codes[0]} is not in slot 5 on ASC (${[...new Set(live.sections.flatMap((s) => s.slots))].join(" ")})`);
  }

  const { theirDisclaimer, ...meta } = src.meta;
  return { data: { meta: { ...meta, theirDisclaimer }, minors }, errors: [...new Set(errors)], notes: [...new Set(notes)] };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const catalog = await readJson(path.join(ROOT, "public/data/catalog.json"), null);
  const prereg = await readJson(path.join(ROOT, "public/data/prereg.json"), null);
  const { data, errors, notes } = await buildMinors({ catalog, prereg });
  console.log(`minors: ${data.minors.length} minors, ${data.minors.reduce((n, m) => n + m.baskets.reduce((k, b) => k + b.items.length, 0), 0)} basket entries`);
  for (const n of notes) console.log("  note:", n);
  for (const e of errors) console.log("  ERROR:", e);
  process.exit(errors.length ? 1 : 0);
}
