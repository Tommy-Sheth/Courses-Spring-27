/*
 * scrape-asc.browser.js — refresh the data from ASC yourself.
 *
 * 1. Log in at https://asc.iitb.ac.in/acadmenu/index.jsp
 * 2. Open the browser console (F12, Console tab) on that page.
 * 3. Edit CURRENT and GRADED below if needed, paste this whole file, press Enter.
 * 4. Wait (about 25 minutes for 9 semesters and the syllabus pages). Progress prints in the console.
 * 5. asc-courses-bundle.json downloads. Put it in data/asc/ and run:  npm run build:data
 *
 * It only reads pages you can already see on ASC, and it saves course data only: no names,
 * roll numbers or grades of any student (section roll lists are skipped on purpose).
 */
(async () => {
  const CURRENT = { year: 2026, semester: 2 }; // academic year 2026-27, semester 2 = Spring 2027
  const GRADED = [[2022, 1], [2022, 2], [2023, 1], [2023, 2], [2024, 1], [2024, 2], [2025, 1], [2025, 2], [2026, 1]];
  const CONCURRENCY = 6;

  const origin = "https://asc.iitb.ac.in";
  const T = (s) => (s || "").replace(/\s+/g, " ").trim();
  const get = async (url, opts) => new DOMParser().parseFromString(await (await fetch(url, { credentials: "include", ...opts })).text(), "text/html");
  const pool = async (items, n, fn) => {
    let i = 0;
    await Promise.all(
      Array.from({ length: n }, async () => {
        while (i < items.length) {
          const k = i++;
          try {
            await fn(items[k]);
          } catch (e) {
            console.warn(e);
          }
        }
      }),
    );
  };

  // Department groups from the Running Courses page
  const deptDoc = await get(`${origin}/academic/utility/allDept.jsp`);
  const deptLinks = [...deptDoc.querySelectorAll("a")].map((a) => new URL(a.getAttribute("href"), `${origin}/academic/utility/`));
  const deptNames = [...deptDoc.querySelectorAll("tr")].map((tr) => [...tr.children].map((td) => T(td.innerText))).filter((r) => r.length === 3 && /\d/.test(r[2]));

  const SES = /(Mon|Tue|Wed|Thu|Fri|Sat|Sun)-([A-Z0-9]+)-(\d\d:\d\d):\d\d-(\d\d:\d\d):\d\d-/g;
  const parseSlot = (raw) => {
    raw = T(raw);
    const label = (raw.match(/^(\S+)\s/) || [, raw])[1];
    const hits = [...raw.matchAll(SES)];
    return { label, ses: hits.map((h, i) => [h[1], h[2], h[3], h[4], raw.slice(h.index + h[0].length, i + 1 < hits.length ? hits[i + 1].index : raw.length).trim()]) };
  };
  const runningRows = async (year, sem, full) => {
    const rows = [];
    await pool(deptLinks.map((u, i) => [u, i]), 4, async ([u0, i]) => {
      const u = new URL(u0);
      u.searchParams.set("year", year);
      u.searchParams.set("semester", sem);
      const doc = await get(u);
      // columns are found by their headings: ASC adds and moves them (e.g. "Enrolled students")
      const head = [...doc.querySelectorAll("tr")].map((tr) => [...tr.children].map((x) => T(x.textContent))).find((h) => h.includes("Course Code") && h.includes("Slot"));
      if (!head) throw new Error("Running Courses page has no course table; are you still signed in?");
      const col = (name) => {
        const k = head.indexOf(name);
        if (k < 0) throw new Error(`Running Courses has no "${name}" column`);
        return k;
      };
      const C = { code: col("Course Code"), name: col("Course Name"), type: col("Course Type"), ins: col("Instructor(s)"), venue: col("Venue"), slot: col("Slot"), div: col("Division"), lim: col("Registration Limit"), res: col("Restrictions") };
      const cat = head.findIndex((x) => x.startsWith("Course content categ"));
      for (const tr of doc.querySelectorAll("tr")) {
        const td = [...tr.children];
        if (td.length < 12 || !/^\d+$/.test(T(td[0].innerText)) || T(td[1].innerText) !== "timetable") continue;
        const base = { p: u.searchParams.get("deptcd"), dn: deptNames[i]?.[1], c: T(td[C.code].innerText), n: T(td[C.name].innerText), ins: T(td[C.ins].innerText) };
        if (!full) {
          rows.push(base);
          continue;
        }
        const sl = parseSlot(td[C.slot].innerText);
        const r = [...td[C.res].querySelectorAll("tr")].map((x) => [...x.children].map((c) => T(c.innerText))).filter((x) => x.length === 6 && x[0] !== "Course Code").map((x) => x.slice(1));
        // the "View Section Detail" column lists students' roll numbers per section: never read it
        rows.push({ ...base, ct: T(td[C.type].innerText), cat: cat < 0 ? "" : T(td[cat].innerText), v: T(td[C.venue].innerText), sl: sl.label, ses: sl.ses, div: T(td[C.div].innerText), lim: T(td[C.lim].innerText), r, dd: "" });
      }
    });
    return rows;
  };

  // 1. the semester being planned, full detail, packed
  console.log("Running courses for", CURRENT);
  const cur = await runningRows(CURRENT.year, CURRENT.semester, true);
  if (!cur.length) throw new Error("No running courses found. Sign in to ASC again, then re-run.");
  const dict = [];
  const di = (s) => {
    let i = dict.indexOf(s);
    if (i < 0) {
      dict.push(s);
      i = dict.length - 1;
    }
    return i;
  };
  const courses = {};
  const secs = [];
  for (const o of cur) {
    const c = (courses[o.c] ??= { n: o.n, ct: o.ct, cat: di(o.cat), p: di(o.p), dn: di(o.dn) });
    const rr = o.r.map((x) => [x[0], di(x[1]), di(x[2]), x[3][0], x[4][0]].join("|")).join(";");
    if (rr && (!c.r || rr.length > c.r.length)) c.r = rr;
    secs.push([o.c, o.ins, o.sl, o.ses.map((s) => s.slice(0, 4).join(" ") + (s[4] ? " @" + s[4] : "")).join(","), o.div, o.lim, di(o.dd), o.v.replace(/\s*FullSemester$/, "")]);
  }

  // 2. credits from Course Information (department wise)
  console.log("Credits");
  const listDoc = await get(`${origin}/academic/CourseRegistration/Common/newallCourse.jsp`);
  const depts = [...listDoc.querySelectorAll("a")].map((a) => (a.getAttribute("onclick") || a.getAttribute("href") || "").match(/openIt\('([^']*)','([^']*)','([^']*)'\)/)).filter(Boolean);
  const need = new Set(Object.keys(courses).map((c) => c.replace(/\s+/g, "")));
  const credits = {};
  for (const m of depts) {
    const doc = await get(`${origin}/academic/CourseRegistration/Common/allCourse.jsp`, { method: "POST", body: new URLSearchParams({ view: m[1], deptcd: m[2], deptname: m[3] }) });
    for (const tr of doc.querySelectorAll("tr")) {
      const c = [...tr.children].map((x) => T(x.innerText));
      if (c.length === 5 && need.has(c[0].replace(/\s+/g, "")) && c[2]) credits[c[0].replace(/\s+/g, "")] = c[2];
    }
  }

  // 3. past semesters: who taught what, and grading statistics per course
  const past = {};
  const grades = {};
  for (const [y, s] of GRADED) {
    const key = `${y}-${s}`;
    const rows = await runningRows(y, s, false);
    const m = {};
    for (const r of rows) {
      const e = (m[r.c] ??= [r.n, [], r.p]);
      if (r.ins && !e[1].includes(r.ins)) e[1].push(r.ins);
    }
    past[key] = m;
    const g = (grades[key] = {});
    let done = 0;
    await pool(Object.keys(m), CONCURRENCY, async (code) => {
      const doc = await get(`${origin}/academic/Grading/statistics/gradstatforcrse.jsp?year=${y}&semester=${s}&txtcrsecode=${encodeURIComponent(code)}&submit=SUBMIT`);
      const counts = {};
      for (const tr of doc.querySelectorAll("tr")) {
        const c = [...tr.children];
        if (c.length !== 2) continue;
        const gr = T(c[0].innerText);
        const n = T(c[1].innerText);
        if (/^[A-Z]{2}$/.test(gr) && /^\d+$/.test(n)) counts[gr] = Number(n);
      }
      if (Object.keys(counts).length) g[code] = counts;
      if (++done % 100 === 0) console.log(key, done, "/", Object.keys(m).length);
    });
    console.log(key, "done:", Object.keys(g).length, "graded courses");
  }

  // 4. pre-registration criteria (whatever ASC currently shows)
  const pr = await get(`${origin}/academic/CourseRegistration/Common/regCriteria.jsp`);
  const trs = [...pr.querySelectorAll("tr")].map((tr) => [...tr.children].map((c) => (c.innerText || "").trim()));
  const h = trs.findIndex((r) => r[0] === "Course Code");
  const prCourses = [];
  let cat = null;
  let curC = null;
  const rule = (r) => ({ max: Number(r[0]) || null, allow: r[1], batch: r[2], dept: r[3] || "", programs: r[4].split("\n").map((x) => x.trim()).filter(Boolean), acad: r[5], lo: r[6], hi: r[7] });
  for (const r of trs.slice(h + 1)) {
    if (r.length === 1) cat = r[0].trim();
    else if (r.length === 11) prCourses.push((curC = { category: cat, code: r[0].trim(), name: r[1].trim(), maxCourse: Number(r[2]) || null, rules: [rule(r.slice(3))] }));
    else if (r.length === 8 && curC) curC.rules.push(rule(r));
  }
  const prSem = (T(pr.body.innerText).match(/Criteria for (\d{4}) & (\d)/) || []).slice(1).join("-") || null;

  // 5. course syllabus pages: description, references, credits. The page cuts the code it is given to
  //    6 characters ("AE 6104" would become "AE 610", another course), so codes go without the space.
  console.log("Course syllabus pages");
  const details = {};
  const field = (doc) => {
    const x = {};
    for (const tr of doc.querySelectorAll("tr")) {
      const c = [...tr.children];
      if (c.length === 2) x[c[0].textContent.trim()] = c[1].textContent.replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
    }
    return x;
  };
  let dn = 0;
  await pool(Object.keys(courses), CONCURRENCY, async (code) => {
    const x = field(await get(`${origin}/academic/CourseRegistration/Common/crsedetail.jsp?ccd=${encodeURIComponent(code.replace(/\s+/g, ""))}&view=`));
    details[code] = { name: x["Course Name"] || "", desc: x["Description"] || "", refs: x["Text Reference"] || "", type: x["Type"] || "", half: x["Half Semester"] || "", credits: x["Total Credits"] || "", updated: (x["Last Update"] || "").slice(0, 10) };
    if (++dn % 100 === 0) console.log("syllabus", dn, "/", Object.keys(courses).length);
  });

  const bundle = { version: 1, scraped: new Date().toISOString(), current: { ...CURRENT, dict, courses, secs }, credits, past, grades, prereg: { semester: prSem, courses: prCourses }, details };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(bundle)], { type: "application/json" }));
  a.download = "asc-courses-bundle.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  console.log("Done. Saved asc-courses-bundle.json");
})();
