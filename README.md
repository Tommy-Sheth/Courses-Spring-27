# Course Finder, IIT Bombay

A personal planning tool for Spring 2027, built on data from ASC
(asc.iitb.ac.in, Academic → All About Courses).

- **Courses**: every running course with its slot, professors, credits and divisions. Each row carries a
  grade strip summarising how the course has been graded since Autumn 2022. Open a course to see the
  grading semester by semester, with the professors who taught it each time, who may register, and the
  pre-registration criteria.
- **Professors**: search anyone to see what they teach this semester, every course they have taught
  since Autumn 2022, and the grade distribution for each run.
- **Planner**: your pre-registration list in priority order, each course with its slot and professor,
  drawn on the institute week (8:00 to 18:00). Clashes are hatched in red. Click a free slot to list the
  courses that run in it. Copy the list for ASC, download it as CSV, or share it as a link.

## Run it

Needs Node.js 18.18 or newer.

```bash
npm install
# put the ASC bundle at data/asc/asc-courses-bundle.json (see "Refreshing the data")
npm run build:data   # writes public/data/catalog.json and grades.json
npm run dev          # http://localhost:3000
```

`npm run build` writes a static copy to `out/` that you can open with any static server
(`npm start` runs `npx serve out`). Run `npm run build:data` first: without the data files the
site shows an error asking for them.

## Publish on GitHub Pages

Every push to `main` builds the site and publishes it at
https://tommy-sheth.github.io/Courses-Spring-27/ (`.github/workflows/pages.yml`).

1. Once: Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. Commit the site data: run `npm run build:data`, then commit `public/data/catalog.json` and
   `public/data/grades.json`. The build stops with an error if `catalog.json` is missing.
3. Push to `main`. The Actions tab shows the build; the site updates a minute or two later.

To refresh the data later, repeat step 2 and push.

## Refreshing the data

1. Log in to ASC in your browser, open the console (F12) and paste `scripts/scrape-asc.browser.js`.
   Set `CURRENT` (the semester you are planning) and `GRADED` (past semesters) at the top first.
   It downloads `asc-courses-bundle.json` when done, in about 20 minutes for 9 semesters.
2. Put that file in `data/asc/`.
3. Run `npm run build:data`. It writes `public/data/catalog.json` and `public/data/grades.json`.
   Commit both files and push to update the website.

`data/source/Prerequisite.xlsx` adds prerequisites and equivalent courses where it has them.

## Notes on the data

- ASC publishes grading statistics per course and semester, not per division. When several professors
  taught a course in one semester, they are all listed against the same distribution.
- The mean grade point counts letter grades only (AP and AA = 10 down to DD = 4, FR and FF = 0).
  AU, PP, II and similar are shown separately.
- Meeting times and venues come from ASC's timetable entries for each section. The institute slot grid
  in `lib/slots.ts` is the fallback, and draws the background of the week view.
- Pre-registration criteria are whatever ASC showed when the data was collected. In December 2026 that
  was still the Autumn 2026 list.

## Layout

```
app/          page shell and styles
components/   CoursesView, CourseDetail, ProfessorsView, PlannerView, WeekGrid, GradeStrip
lib/          data loading and indexes, slot grid and clash checks, grade maths, plan storage, routing
scripts/      scrape-asc.browser.js (run on ASC in your browser), build-data.mjs (bundle → site data)
data/         ASC bundle and credits, prerequisite sheet
```
