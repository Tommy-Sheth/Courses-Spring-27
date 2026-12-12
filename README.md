# Course Finder, IIT Bombay

A personal planning tool for Spring 2027, built on data from ASC
(asc.iitb.ac.in, Academic → All About Courses, and the pre-registration pages).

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
- **Professors**: search anyone to see what they teach this semester, every course they have taught
  since Autumn 2022, and the grade distribution for each run.
- **Planner**: your list in priority order, drawn on the institute week (8:00 to 18:00) with lab slots in
  their own lane. Clashes are hatched in red. Click a free slot or lab slot to list the courses that run
  in it. Copy the list for ASC, download it as CSV, share it as a link, add it to your calendar (.ics,
  weekly events in India time) or save the timetable as an image.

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

## Privacy

- **Your details, plan, shortlist and hidden courses never leave your browser.** They are kept in localStorage, are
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

1. Log in to ASC in your browser, open the console (F12) and paste `scripts/scrape-asc.browser.js`.
   Set `CURRENT` (the semester you are planning) and `GRADED` (past semesters) at the top first.
   It downloads `asc-courses-bundle.json` when done, in about 20 minutes for 9 semesters.
2. For pre-registration, open the round's criteria page on ASC (Pre-registration → criteria) and paste
   `scripts/scrape-prereg.browser.js` in the console. It downloads `prereg-portal.json`.
3. Put both files in `data/asc/`.
4. Run `npm run build:data`. It writes the three files in `public/data/` and runs the privacy check.
   Commit them and push to update the website.

`data/source/Prerequisite.xlsx` adds prerequisites and equivalent courses where it has them.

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
              WeekGrid, MultiPick, Elig, Hide, GradeStrip
lib/          data loading and indexes, eligibility checks (profile.ts), filters in the link,
              slot grid and clash checks, grade maths, plan, shortlist and hidden-course storage,
              calendar and image export
scripts/      scrape-asc.browser.js and scrape-prereg.browser.js (run on ASC in your browser),
              build-data.mjs (ASC files → site data), check-privacy.mjs
data/         ASC files (git-ignored), prerequisite sheet
```
