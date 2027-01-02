# Course Finder, IIT Bombay

A planning tool for Spring 2027, built on data from ASC (asc.iitb.ac.in, Academic → All About Courses,
the course syllabus pages and the pre-registration pages), departments' own minor pages, and the SSS
2026-27 Minor Info Guide.

> **Disclaimer.** Course Finder is an unofficial tool made by students. It is not run or checked by
> IIT Bombay, ASC, UGAC or SSS. Data is copied from ASC, department websites and the Minor Info Guide on the dates shown on
> the site, may have changed since, and may contain mistakes. Eligibility, clash, timetable and minor
> checks are a guide only: always check ASC, your department and the official rules yourself before you
> register, apply or rank.

- **Courses**: every running course with its slot, professors, credits and divisions. Filter by several
  departments at once, level, type, category, slot or lab slot (L1–L6, LX), courses in pre-registration,
  courses that fit your plan, and courses you can take. Filters are kept in the link, so a filtered list
  can be shared. Hide courses or whole departments you are not interested in (the eye button on each
  row, or "Hide departments"); they stay out of both lists until you show them again, with Undo and
  "Unhide all" a click away. Open a course to see whether you can take it and why, its grading semester by semester
  with fail rates, and how this semester's professors graded it before.
- **Pre-registration**: the current round as ASC posts it: high-demand courses (apply to each) and the
  HASMED and Minor rounds (rank your preferences), with seats, slots, past grading and the full criteria.
  Each course shows whether it is open to you. Star courses to build a shortlist per round, reorder it,
  check it for clashes, copy it in the order to enter on ASC, or move it into the planner. A countdown
  shows when the round closes.
- **Minors**: 21 minors: the 17 in the SSS Minor Info Guide plus Aerospace, Biosciences, Metallurgy and
  Environmental Science, found on department websites and in ASC's minor round. Where a department publishes
  its minor, its page decides the rules and baskets; the guide fills in where it doesn't; course names,
  credits and slots are ASC's. Each minor shows its rules, every basket course, which run this semester and
  are in ASC's minor round (with seats), a "Sources disagree" box wherever the department, the guide and ASC
  differ (and which one the page follows), and things that don't add up ("Check with the department").
  Mark the minors you're doing to track progress from the courses you've passed and your plan. The Courses
  tab can filter by minor basket.
- **NPTEL**: NPTEL's January–April 2027 course list with filters (discipline, institute, duration, level, core or
  elective, new or rerun, start and exam date), links to each course, the dates that matter, the steps to take one
  for credit, the blank department form, and a shortlist that copies into the form. Rules differ a little between
  departments: check with yours.
- **Course descriptions**: each course page shows ASC's description and reading list from its course
  syllabus page, with the date ASC last changed that page.
- **Compare**: up to three courses side by side (slots, professors, eligibility, prerequisites, rounds,
  minor baskets, mean and median grade, fail rate, class size, clashes) with their grade distributions
  overlaid on one chart.
- **Professors**: search anyone to see what they teach this semester, every course they have taught
  since Autumn 2022, and the grade distribution for each run.
- **Timetable builder** (in the Planner): mark each course Fixed (must take, this section: for core
  courses), Must (any section) or Maybe (only if it fits), and pick preferences (nothing before 9:30,
  Friday afternoon free, a day off, done by 5 pm, fewer days and gaps). Every clash-free choice of
  sections is listed, best first, with what each one gives up; "Use this" applies it (with Undo).
  "Add your core courses" helps first-years add their division's sections from ASC, shows other years the
  courses their department runs in parallel S-sections, and takes a pasted list of core course codes.
- **Planner**: your list in priority order, drawn on the institute week (8:00 to 18:00) with lab slots in
  their own lane. Clashes are hatched in red. Click a free slot or lab slot to list the courses that run
  in it. Copy the list for ASC, download it as CSV, share it as a link, add it to your calendar (.ics,
  weekly events in India time) or save the timetable as an image.
- **Manual edits** (in the Planner): when ASC is wrong or changes after this site was last refreshed,
  press **Edit** on a planned course to change its name, credits, department, kind, professors,
  registration limit, slot times and venue (per section or per meeting) and add a remark, or press
  **Add a course or tutorial by hand** for something ASC doesn't list (code, name, sections, institute
  slots or exact times, venue, remark). Your version wins over ASC's wherever you changed something and
  is tagged "Edited by you" / "Added by you" everywhere, with ASC's original shown on the course page.
  Anything left alone keeps following ASC, and eligibility stays ASC's (a course you add isn't checked).
  "Reset to ASC" undoes an edit. If ASC later changes a course you edited, or drops it, the Planner says
  so. Edits can be saved to a file and loaded back. They live in this browser only: they are not put in
  share links, and added courses are left out of the NPTEL list.

### Can I take it?

Open **My details** (top right) and fill in what you like: programme, department, batch, academic
standing, CPI and the courses you have passed (paste a whole results page if you want; only course codes
are kept). The site then checks each course against:

- registration restrictions (the most specific matching row decides, as ASC's catch-all rows imply),
- "Who can apply" for high-demand courses,
- the Allow and Deny rows of the HASMED and Minor rounds (open if you match an Allow row and no Deny row),
- prerequisites from ASC's prerequisite sheet, counting equivalent courses.

A course is open if any way in is open (regular registration or a round) and its prerequisites are met.
Where a detail is missing the answer is "Can't tell yet", with what to add. Always confirm on ASC.

## Also

- **What changed**: each data refresh is compared with the previous one (new and dropped courses, slot,
  professor, venue, limit and seat changes), shown on the About page.
- **Offline**: after one visit the site works without a connection, and can be installed as an app.
- **Report a mistake**: links on every course and minor page open a GitHub issue form with the course code
  filled in (and nothing about the student).

## Privacy

- **Your details, minors, plan, shortlist, hidden courses, comparisons and manual edits never leave your browser.** They are kept in localStorage, are
  never put in a link, and the site has no server to send them to. The font is served from the site
  itself, so pages make no requests to anyone else. "Clear my details" removes them.
- **No student data is published.** The scrapers read course-level pages only: section rosters, the
  "You:" box and the "For you" column on the pre-registration pages are never read.
- **Small classes are hidden.** Grade counts for any course-semester with fewer than 5 graded students
  are left out ("grades hidden for privacy"), so no one's grade can be worked out.
- `npm run check:privacy` scans every file in `public/data/` for roll numbers, long ID numbers, email
  addresses, phone numbers and unsuppressed small classes. It runs after every `npm run build:data` and
  before every deploy; the deploy stops if it finds anything.
- The raw ASC exports in `data/asc/` are git-ignored. Never commit them.

## Run it

Needs Node.js 18.18 or newer.

```bash
npm install
# put the ASC files in data/asc/ (see "Refreshing the data")
npm run build:data   # writes public/data/catalog.json, grades.json and prereg.json, then checks them
npm run dev          # http://localhost:3000
```

`npm run build` writes a static copy to `out/` that you can open with any static server
(`npm start` runs `npx serve out`). Run `npm run build:data` first: without the data files the
site shows an error asking for them.

## Publish on GitHub Pages

Every push to `main` builds the site and publishes it at
https://tommy-sheth.github.io/Courses-Spring-27/ (`.github/workflows/pages.yml`).

1. Once: Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. Commit the site data: run `npm run build:data`, then commit `public/data/catalog.json`,
   `public/data/grades.json` and `public/data/prereg.json`.
3. Push to `main`. The Actions tab shows the build; the site updates a minute or two later.

To refresh the data later, repeat step 2 and push.

## Refreshing the data

**Quick refresh (running courses and credits only):** run the first two steps of `scripts/scrape-asc.browser.js` on ASC, save the result as `data/asc/current.json` (`{scraped, current, credits}`) and run `npm run build:data`. Grading statistics, descriptions and pre-registration stay as they were; What changed is regenerated from the new running courses.

1. Log in to ASC in your browser, open the console (F12) and paste `scripts/scrape-asc.browser.js`.
   Set `CURRENT` (the semester you are planning) and `GRADED` (past semesters) at the top first.
   It downloads `asc-courses-bundle.json` when done, in about 25 minutes for 9 semesters and the
   course syllabus pages (descriptions).
2. For pre-registration, open the round's criteria page on ASC (Pre-registration → criteria) and paste
   `scripts/scrape-prereg.browser.js` in the console. It downloads `prereg-portal.json`.
3. Put both files in `data/asc/`.
4. Run `npm run build:data`. It writes the files in `public/data/` and runs the privacy check.
   Commit them and push to update the website.

`data/source/Prerequisite.xlsx` adds prerequisites and equivalent courses where it has them.

### NPTEL

Put NPTEL's course list (.xlsx) at `data/asc/nptel-courses.xlsx` (git-ignored), update the dates and links in
`data/source/nptel.json` from NPTEL's timeline, and run `npm run build:nptel`. It writes `public/data/nptel.json`
and runs the privacy check. The blank form is `public/forms/nptel-enrolment-form.pdf`.

### Minor baskets

`data/source/minors.json` is our transcription of each department's own minor page where it has one
(read on the date in `meta.deptChecked`), with the
[Minor Info Guide](https://docs.google.com/document/d/1rJUNBIOr5h2tNxVU8tQUAtQDgGAJT_xmL90mqR9KRkE/edit)
(Team SSS 2026-27, read on `meta.checked`) filling in where a department publishes nothing. Each minor lists
its `sources` (the first decides), and `disagree` says in plain words where the department, the guide and
ASC differ and which one we followed; the site shows it on the minor's page. Rules are in our own words;
course codes and names are as the source has them (the site shows ASC's name for running courses).

After editing, run `npm run check:minors`. With the guide's text saved locally as
`data/source/minors-src.txt` (not committed), the check confirms every course code in the guide is in the
data unless it is listed in a minor's `dropped`, and every code in the data is in the guide unless it is
marked as coming from a department page or ASC (`src`, or `added`). It also lists courses in ASC's minor
round that a minor doesn't list and names that differ from ASC. `npm run build:data` runs the same check and
writes `public/data/minors.json`.

The IDC (Design) and IEOR minors are not offered and are left out.

## Tests

```bash
npm test             # eligibility rules, timetable builder, minor progress, plan links, calendar export, manual edits
npm run build && npm run test:e2e   # the built site in a browser: desktop, phone (no sideways scroll), offline
```

Both run on every push (`.github/workflows/checks.yml`) and before every deploy.

## Notes on the data

- ASC publishes grading statistics per course and semester, not per division. When several professors
  taught a course in one semester, they are all listed against the same distribution.
- The mean grade point counts letter grades only (AP and AA = 10 down to DD = 4, FR and FF = 0).
  The fail rate is the share of FR and FF among letter grades.
- Meeting times and venues come from ASC's timetable entries for each section. The institute slot grid
  in `lib/slots.ts` is the fallback, and draws the background of the week view. Lab slot times are the
  ones ASC lists (L1–L4 and LX 14:00–16:55, L5 Wed and L6 Fri 9:30–12:30).
- Pre-registration criteria are whatever ASC showed when the data was collected (the date is on the
  Pre-registration tab).

## Layout

```
app/          page shell and styles
components/   CoursesView, CourseDetail, PreregView, ProfessorsView, PlannerView, ProfileDrawer,
              WeekGrid, MultiPick, Elig, Hide, GradeStrip, Builder, MinorsView, CompareView,
              AboutView, Disclaimer
lib/          data loading and indexes, eligibility checks (profile.ts), filters in the link,
              slot grid and clash checks, grade maths, plan, shortlist and hidden-course storage,
              calendar and image export, timetable builder, minor progress, compare, offline support
scripts/      scrape-asc.browser.js and scrape-prereg.browser.js (run on ASC in your browser),
              build-data.mjs (ASC files → site data), minors.mjs (minor checks), check-privacy.mjs
tests/        unit.test.ts (npm test), e2e.cjs (npm run test:e2e)
data/         ASC files (git-ignored), prerequisite sheet
```
