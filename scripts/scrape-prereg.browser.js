/*
 * scrape-prereg.browser.js — refresh the Pre-registration tab from ASC.
 *
 * 1. Log in and open https://portal.iitb.ac.in/asc/JSP/prereg/criteria.jsp ("Eligibility criteria").
 * 2. Open the browser console (F12, Console tab), paste this whole file, press Enter.
 * 3. prereg-portal.json downloads. Put it in data/asc/ and run:  npm run build:data
 *
 * Course columns only. The page also shows your own batch, programme and CPI ("You: …") and a
 * "For you" column; this script never reads either, so nothing about you ends up in the file.
 */
(() => {
  const T = (s) => (s || "").replace(/[ \t]+/g, " ").replace(/\n\s*\n/g, "\n").trim();
  const tableWith = (header) => [...document.querySelectorAll("table")].find((t) => [...t.querySelectorAll("th")].some((th) => th.innerText.trim() === header));

  const round = ([...document.querySelectorAll("h1,h2,h3,p,div")].map((e) => T(e.innerText)).find((t) => /^\d{4}-\d$/.test(t))) || null;

  // High-demand courses: Course | Who can apply | Seats | Closes | (For you: skipped)
  const hdTable = tableWith("Who can apply");
  const hd = [...(hdTable?.querySelectorAll("tbody tr") ?? [])].map((tr) => {
    const c = [...tr.children].slice(0, 4).map((td) => T(td.innerText)); // first four columns only
    const [code, ...name] = c[0].split("\n");
    const [closes, ...status] = (c[3] || "").split("\n");
    return [code, name.join(" "), c[1], c[2], closes, status.join(" ")];
  });

  // HASMED / Minor rounds: one header row per round, a course row, then more rule rows for that course
  const rTable = tableWith("Group seats");
  const groups = [];
  let g = null;
  let cur = null;
  for (const tr of rTable?.querySelectorAll("tbody tr") ?? []) {
    const r = [...tr.children].map((td) => T(td.innerText));
    if (r.length === 1) {
      g = [r[0].split(" ")[0], []];
      groups.push(g);
    } else if (r.length === 8 && g) {
      const [code, name, seats] = r[0].split("\n");
      cur = [code, name, (seats || "").replace("Course seats: ", ""), [r.slice(1).join(" | ")]];
      g[1].push(cur);
    } else if (r.length === 7 && cur) cur[3].push(r.join(" | "));
  }

  const data = { round, updated: new Date().toISOString().slice(0, 10), hd, groups };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  a.download = "prereg-portal.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  console.log(`Saved prereg-portal.json: ${hd.length} high-demand courses, ${groups.map((x) => `${x[1].length} ${x[0]}`).join(", ")}`);
})();
