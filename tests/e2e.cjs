/**
 * Browser tests on the built site (out/), desktop and phone. Run `npm run build` first, then `npm run test:e2e`.
 * Serves out/ under BASE (default /Courses-Spring-27, as on GitHub Pages) and fails on any broken check.
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, devices } = require("playwright");

const BASE = process.env.BASE_PATH ?? "/Courses-Spring-27";
const OUT = path.join(__dirname, "..", "out");
const PORT = 8790;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff", ".webmanifest": "application/manifest+json", ".xml": "application/xml", ".txt": "text/plain", ".svg": "image/svg+xml" };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (!p.startsWith(BASE)) return res.writeHead(404).end();
  p = p.slice(BASE.length) || "/";
  let file = path.join(OUT, p);
  if (!file.startsWith(OUT)) return res.writeHead(403).end();
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});

const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures.push(what);
};

(async () => {
  await new Promise((r) => server.listen(PORT, r));
  const URL = `http://localhost:${PORT}${BASE}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  const foreign = new Set();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("request", (r) => {
    const u = r.url();
    if (!u.startsWith(`http://localhost:${PORT}`) && !u.startsWith("data:") && !u.startsWith("blob:")) foreign.add(u);
  });
  const count = async () => (await page.textContent(".count span")).trim();

  /* courses */
  await page.goto(URL);
  await page.waitForSelector(".row");
  check(/^\d+ of \d+ courses$/.test(await count()), "course list loads");
  check((await page.locator(".banner").count()) === 1, "first-visit disclaimer banner shows");
  check((await page.locator(".foot .disclaimer").count()) === 1, "footer disclaimer shows");
  await page.click(".banner .btn");
  await page.selectOption('select[aria-label="Minor basket"]', "cse");
  await page.waitForTimeout(100);
  const cseCount = Number((await count()).split(" ")[0]);
  check(cseCount > 3, `CSE minor filter lists ${cseCount} running courses`);
  check(decodeURIComponent(await page.evaluate(() => location.hash)).includes("minor=cse"), "minor filter is kept in the link");

  /* course page */
  await page.goto(URL + "#/courses/CS%20218");
  await page.waitForSelector(".detail");
  check((await page.locator("table.sections tbody tr").count()) >= 1, "sections table on the course page");
  check((await page.locator(".counts .tag--minor").count()) >= 1, "course page shows the minor baskets it counts toward");
  await page.waitForSelector(".ctext p", { timeout: 10000 }).catch(() => {});
  check((await page.locator(".ctext p").count()) >= 1, "course page shows ASC's description");
  check((await page.locator(".bars__col").count()) >= 8, "grade chart on the course page");
  await page.click('.detail__tools button:has-text("Compare")');
  check((await page.locator(".cmpbar").count()) === 1, "compare bar appears");

  /* compare */
  await page.goto(URL + "#/compare?c=CS%20218&c=EE%20230");
  await page.waitForSelector("table.cmp");
  check((await page.locator("table.cmp thead th").count()) === 3, "compare shows two courses side by side");
  check((await page.locator(".gcmp__bar").count()) > 0, "compare grade chart draws");

  /* minors */
  await page.goto(URL + "#/minors");
  await page.waitForSelector(".minors__list li");
  check((await page.locator(".minors__list li").count()) === 21, "21 minors listed");
  await page.goto(URL + "#/minors/cse");
  await page.waitForSelector(".basket");
  check((await page.locator(".basket__table tbody tr").count()) >= 13, "CSE minor basket rows");
  check((await page.locator(".foot .disclaimer").count()) === 1, "minor page has the disclaimer");
  check((await page.locator(".sourcebox").count()) >= 1, "minor page credits its sources");
  check((await page.locator(".disagree li").count()) >= 1, "minor page says where its sources disagree");
  await page.check('label:has-text("doing this minor") input');
  const stored = await page.evaluate(() => localStorage.getItem("course-finder.profile.v1"));
  check(/"minors":\["cse"\]/.test(stored ?? ""), "chosen minor is saved in this browser");
  check(!decodeURIComponent(await page.evaluate(() => location.href)).includes("cse\"]"), "chosen minor is not in the link");

  /* planner + builder */
  await page.evaluate(() =>
    localStorage.setItem(
      "course-finder.plan.v2",
      JSON.stringify([
        { code: "CS 218", section: 0, role: "must" },
        { code: "EE 230", section: 0, role: "must" },
        { code: "CS 228", section: 0, role: "maybe" },
      ]),
    ),
  );
  await page.goto(URL + "#/planner");
  await page.reload();
  await page.waitForSelector(".plan__item");
  check((await page.locator(".seg--role").count()) === 3, "each planned course has Fixed/Must/Maybe");
  await page.waitForSelector(".builder");
  const opts = await page.locator(".option").count();
  const blocked = await page.locator(".builder .warnbox").count();
  check(opts > 0 || blocked > 0, `builder answers (${opts} options${blocked ? ", or a clash report" : ""})`);
  await page.click(".core__toggle");
  check((await page.locator(".core__body").count()) === 1, "core-course helper opens");
  await page.check('label:has-text("No classes before 9:30") input');
  check((await page.locator(".option__costs").count()) === opts, "preferences keep every option");

  /* manual overrides */
  const dlg = page.locator("dialog.drawer--wide");
  const planned = () => page.locator(".plan__item").count();
  const planBefore = await planned();
  await page.click('button:has-text("Add a course or tutorial by hand")');
  await dlg.waitFor({ state: "visible" });
  await dlg.locator('button[type="submit"]:has-text("Save")').click();
  check((await dlg.locator('[role="alert"]').count()) === 1, "override: saving an empty form lists what is missing");
  await dlg.locator('input[placeholder="XX 101"]').fill("zz901");
  await dlg.locator("label:has(span:text-is('Name')) input").fill("My tutorial");
  await dlg.locator('select[aria-label="Add the times of an institute slot"]').selectOption("5A");
  await dlg.locator('input[placeholder="LT 101"]').fill("LH 999");
  await dlg.locator("textarea").fill("optional, moved by the prof");
  await dlg.locator('button[type="submit"]:has-text("Save")').click();
  await page.waitForSelector('.plan__item:has(.plan__top a:has-text("ZZ 901"))');
  const zz = page.locator('.plan__item:has(.plan__top a:has-text("ZZ 901"))');
  check((await planned()) === planBefore + 1, "override: a course added by hand joins the plan");
  check(/Added by you/.test(await zz.textContent()) && /LH 999/.test(await zz.textContent()) && /moved by the prof/.test(await zz.textContent()), "override: added course shows its tag, venue and remark");
  await page.reload();
  await page.waitForSelector('.plan__item:has(.plan__top a:has-text("ZZ 901"))');
  check((await page.locator(".myedits").textContent()).includes("Your manual edits (1)"), "override: edits survive a reload and are listed");
  // edit an ASC course: change its venue, then put it back
  const cs = page.locator('.plan__item:has(.plan__top a:has-text("CS 218"))');
  await cs.locator('button:has-text("Edit")').click();
  await dlg.waitFor({ state: "visible" });
  await dlg.locator('input[placeholder="LT 101"]').first().fill("Hand-typed hall 7");
  await dlg.locator('button[type="submit"]:has-text("Save")').click();
  await page.waitForSelector('.plan__item:has(.plan__top a:has-text("CS 218")) .tag--mine');
  check(/Hand-typed hall 7/.test(await cs.textContent()) && /Edited by you/.test(await cs.textContent()), "override: edited venue wins over ASC and is tagged");
  await page.goto(URL + "#/courses/CS%20218");
  await page.waitForSelector(".detail");
  check((await page.locator(".detail .disagree:has-text(\"You edited this course\")").count()) === 1, "override: course page says it was edited and shows ASC's version");
  await page.goto(URL + "#/planner");
  await page.waitForSelector(".myedits");
  await page.locator('.myedits li:has-text("CS 218") button:has-text("Reset to ASC")').click();
  check(!/Hand-typed/.test(await page.locator(".plan__item:has(.plan__top a:has-text('CS 218'))").textContent()), "override: reset brings ASC's venue back");
  await page.locator('.myedits li:has-text("ZZ 901") button:has-text("Delete")').click();
  await page.waitForTimeout(150);
  check((await planned()) === planBefore && (await page.locator(".myedits").count()) === 0, "override: deleting an added course removes it from the plan too");
  // share link never carries manual additions
  const stillHas = await page.evaluate(() => localStorage.getItem("course-finder.overrides.v1"));
  check(stillHas === null, "override: nothing is left in storage once all edits are gone");

  /* pre-registration and about */
  await page.goto(URL + "#/prereg");
  await page.waitForSelector(".prow");
  check((await page.locator(".prow").count()) > 100, "pre-registration rows load");
  /* NPTEL */
  await page.goto(URL + "#/prereg");
  await page.locator('button[aria-label^="Shortlist "]').first().click();
  const starred = () => page.locator('button[aria-label$="from shortlist"]').count();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Page.reload", { ignoreCache: true });
  await page.waitForTimeout(1500);
  await cdp.detach();
  check((await starred()) === 1, "shortlist is kept after a hard refresh");
  // newer data reaches a plain reload, with the shortlist untouched
  const fsx = require("fs");
  const file = require("path").join(__dirname, "..", "out", "data", "catalog.json");
  const original = fsx.readFileSync(file, "utf8");
  try {
    const changed = JSON.parse(original);
    changed.meta.updated = "2099-01-01";
    fsx.writeFileSync(file, JSON.stringify(changed));
    await page.reload();
    await page.waitForTimeout(1500);
    check((await page.locator("body").innerText()).includes("2099") && (await starred()) === 1, "a plain reload shows new data and keeps the shortlist");
  } finally {
    fsx.writeFileSync(file, original);
  }
  const saved = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith("course-finder.")).sort()));
  const before = await saved();
  await page.goto(URL + "#/courses?sort=lastmean");
  await page.waitForSelector(".row__sem");
  const means = (await page.locator(".row__mean").allTextContents()).slice(0, 40).filter(Boolean).map(Number);
  check(means.length > 5 && means.every((x, n) => !n || means[n - 1] >= x), "sorts by the last offering's mean grade");
  check((await saved()) === before && before.includes("course-finder.shortlist.v1"), "sorting leaves saved data as it was");
  await page.goto(URL + "#/courses?noadv=1");
  await page.waitForSelector(".row");
  const shown = await page.locator(".row__code").allTextContents();
  check(shown.length > 0 && (await page.getByLabel("Hide Advanced courses").isChecked()), "advanced courses can be hidden");
  check((await saved()) === before, "hiding them leaves saved data as it was");
  check(await page.locator(".top__by").isVisible(), "header shows who made it");
  await page.goto(URL + "#/nptel");
  await page.waitForSelector(".nrow");
  check((await page.locator(".nrow").count()) === 60, "NPTEL courses load, a page at a time");
  check((await page.locator(".ndates__list li").count()) >= 10, "NPTEL important dates");
  const form = await page.request.get(URL + "forms/nptel-enrolment-form.pdf");
  check(form.ok() && (await form.body()).subarray(0, 4).toString() === "%PDF", "NPTEL form downloads");
  await page.fill('input[aria-label="Search NPTEL courses"]', "aeroacoustics");
  check((await page.locator(".nrow").count()) === 1, "NPTEL search");
  await page.click(".nrow .star");
  check((await page.locator(".nshort li").count()) === 1, "NPTEL shortlist");
  check(decodeURIComponent(await page.evaluate(() => location.hash)).includes("q=aeroacoustics"), "NPTEL filters are kept in the link");

  await page.goto(URL + "#/about");
  await page.waitForSelector(".about");
  check((await page.locator(".about .disclaimer--full").count()) === 1, "About page has the full disclaimer");
  check((await page.locator("#changes").count()) === 1, "About page has What changed");

  /* offline */
  await page.goto(URL);
  await page.waitForSelector(".row");
  const sw = await page.evaluate(async () => {
    const r = await navigator.serviceWorker.ready;
    return !!r.active;
  });
  check(sw, "offline support is installed");
  await page.reload();
  await page.waitForSelector(".row");
  await ctx.setOffline(true);
  await page.reload();
  const offlineRows = await page.waitForSelector(".row", { timeout: 8000 }).then(() => true).catch(() => false);
  check(offlineRows, "works offline after one visit");
  check((await page.locator(".banner--offline").count()) === 1, "says it is offline");
  await ctx.setOffline(false);

  check(foreign.size === 0, `no requests to other sites${foreign.size ? ": " + [...foreign].join(", ") : ""}`);
  check(errors.length === 0, `no page errors${errors.length ? ": " + errors.join(" | ") : ""}`);

  /* phone */
  const phone = await browser.newContext({ ...devices["iPhone 13"] });
  const m = await phone.newPage();
  for (const [hash, sel] of [
    ["", ".row"],
    ["#/courses/CL%20331", ".detail"],
    ["#/prereg", ".prow"],
    ["#/nptel", ".nrow"],
    ["#/minors", ".minors__list li"],
    ["#/minors/robo", ".basket"],
    ["#/minors/aids", ".basket"],
    ["#/minors/chem", ".disagree"],
    ["#/compare?c=CS%20218&c=EE%20230", "table.cmp"],
    ["#/planner", ".planner"],
    ["#/about", ".about"],
  ]) {
    await m.goto(URL + hash);
    await m.waitForSelector(sel);
    await m.waitForTimeout(150);
    const [sw2, w, tabs] = await m.evaluate(() => [document.documentElement.scrollWidth, innerWidth, (() => { const t = document.querySelector(".tabs"); return t.scrollWidth <= t.clientWidth; })()]);
    if (!hash) check(tabs, "phone: all six tabs fit without scrolling");
    const device = devices["iPhone 13"].viewport.width;
    check(sw2 <= device && w <= device, `phone ${hash || "#/courses"}: no sideways scroll or zoom-out (${sw2}/${w}, screen ${device})`);
  }

  await m.goto(URL + "#/planner");
  await m.waitForSelector(".planner");
  await m.click('button:has-text("Add a course or tutorial by hand")');
  await m.waitForSelector("dialog.drawer--wide[open]");
  await m.locator('dialog.drawer--wide select[aria-label="Add the times of an institute slot"]').selectOption("5A");
  await m.waitForTimeout(150);
  const [ew, ed] = await m.evaluate(() => {
    const d = document.querySelector("dialog.drawer--wide");
    return [d.scrollWidth, d.clientWidth];
  });
  check(ew <= ed + 1, `phone: override editor has no sideways scroll (${ew}/${ed})`);
  await m.locator('dialog.drawer--wide button:has-text("Cancel")').click();

  await browser.close();
  server.close();
  console.log(failures.length ? `\n${failures.length} check(s) failed` : "\nall browser checks passed");
  process.exit(failures.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  server.close();
  process.exit(1);
});
