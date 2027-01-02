"use client";
import { useEffect, useMemo, useState } from "react";
import { AboutView } from "@/components/AboutView";
import { CompareView } from "@/components/CompareView";
import { CoursesView } from "@/components/CoursesView";
import { Disclaimer, fmtDate } from "@/components/Disclaimer";
import { MinorsView } from "@/components/MinorsView";
import { NptelView } from "@/components/NptelView";
import { PlannerView } from "@/components/PlannerView";
import { PreregView } from "@/components/PreregView";
import { ProfessorsView } from "@/components/ProfessorsView";
import { ProfileDrawer } from "@/components/ProfileDrawer";
import { UndoToast } from "@/components/Hide";
import { useCompare } from "@/lib/compare";
import { useData } from "@/lib/data";
import { useOverrides, withOverrides } from "@/lib/overrides";
import { useHidden } from "@/lib/hidden";
import { usePlan } from "@/lib/plan";
import { useProfile } from "@/lib/profile";
import { usePwa } from "@/lib/pwa";
import { href, useRoute } from "@/lib/route";
import { useShortlist } from "@/lib/shortlist";

function useTheme() {
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  useEffect(() => {
    const t = document.documentElement.dataset.theme as "light" | "dark" | undefined;
    setTheme(t ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  }, []);
  const flip = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("course-finder.theme", next);
    } catch {
      /* applies for this visit only */
    }
    setTheme(next);
  };
  return { theme, flip };
}

/** First-visit note: unofficial, check ASC. Dismissal is remembered in this browser. */
function useNotice() {
  const KEY = "course-finder.notice.v1";
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(localStorage.getItem(KEY) !== "seen");
    } catch {
      setShow(true);
    }
  }, []);
  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(KEY, "seen");
    } catch {
      /* shows again next visit */
    }
  };
  return { show, dismiss };
}

export default function Page() {
  const { data: base, error } = useData();
  const overrides = useOverrides();
  // the student's manual edits sit on top of ASC's data; with none this is the same object as `base`
  const data = useMemo(() => (base ? withOverrides(base, overrides.store) : null), [base, overrides.store]);
  const { route, hash } = useRoute();
  const plan = usePlan();
  const profile = useProfile();
  const shortlist = useShortlist();
  const hide = useHidden();
  const compare = useCompare();
  const pwa = usePwa();
  const notice = useNotice();
  const [details, setDetails] = useState(false);
  const openDetails = () => setDetails(true);
  const { theme, flip } = useTheme();

  // an edit can shrink a course's sections: keep plan items pointing at a section that exists
  useEffect(() => {
    if (!data || !plan.ready) return;
    for (const p of plan.plan) {
      const n = data.byCode.get(p.code)?.sections.length;
      if (n && p.section >= n) plan.setSection(p.code, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, plan.plan, plan.ready]);

  const credits = data ? plan.plan.reduce((s, p) => s + (data.byCode.get(p.code)?.credits ?? 0), 0) : 0;
  const meta = data?.catalog.meta;

  return (
    <div className="app">
      <header className="top">
        <div className="top__brand">
          <span className="top__name">
            <a href={href({ tab: "courses" })} className="wordmark">
              Course Finder
            </a>
            <span className="top__by">Made by Rudra</span>
          </span>
          <span className="top__meta">{meta?.semester ? `${meta.semester}, IIT Bombay` : "IIT Bombay"}</span>
        </div>
        <nav className="tabs" aria-label="Sections">
          <a href={href({ tab: "courses" })} aria-current={route.tab === "courses" ? "page" : undefined}>
            Courses
          </a>
          {data?.prereg && (
            <a href={href({ tab: "prereg" })} aria-current={route.tab === "prereg" ? "page" : undefined}>
              <span className="tabs__long">Pre-registration</span>
              <span className="tabs__short">Pre-reg</span>
              {shortlist.count > 0 && <span className="tabs__badge">{shortlist.count}</span>}
            </a>
          )}
          {data?.minors && (
            <a href={href({ tab: "minors" })} aria-current={route.tab === "minors" ? "page" : undefined}>
              Minors
            </a>
          )}
          <a href={href({ tab: "nptel" })} aria-current={route.tab === "nptel" ? "page" : undefined}>
            NPTEL
          </a>
          <a href={href({ tab: "professors" })} aria-current={route.tab === "professors" ? "page" : undefined}>
            Professors
          </a>
          <a href={href({ tab: "planner" })} aria-current={route.tab === "planner" ? "page" : undefined}>
            Planner
            {plan.plan.length > 0 && <span className="tabs__badge">{credits ? `${credits} cr` : plan.plan.length}</span>}
          </a>
        </nav>
        <div className="top__tools">
          <button type="button" className={`theme ${profile.has ? "theme--on" : ""}`} onClick={openDetails} aria-haspopup="dialog">
            My details
          </button>
          <button type="button" className="theme" onClick={flip} aria-label="Switch colour theme">
            {theme === "dark" ? "Light" : "Dark"}
          </button>
        </div>
      </header>

      {notice.show && (
        <div className="banner" role="note">
          <p>
            <b>Unofficial student-made tool.</b> Data is copied from ASC and the SSS minor guide and may be out of date or wrong. Always check ASC yourself before you register.
          </p>
          <span className="banner__btns">
            <a href={href({ tab: "about" })}>Read more</a>
            <button type="button" className="btn btn--small" onClick={notice.dismiss}>
              Got it
            </button>
          </span>
        </div>
      )}
      {!pwa.online && (
        <div className="banner banner--offline" role="status">
          <p>You&apos;re offline: showing the copy saved on this device{data ? ` (ASC data from ${fmtDate(data.catalog.meta.updated)})` : ""}.</p>
        </div>
      )}

      <main className="main">
        {error && <p className="empty">Couldn&apos;t load the course data ({error}). Run npm run build:data, then reload.</p>}
        {!data && !error && <p className="loading">Loading courses…</p>}
        {data && route.tab === "courses" && <CoursesView data={data} plan={plan} profile={profile} hide={hide} compare={compare} code={route.code} query={route.query ?? ""} onDetails={openDetails} />}
        {data && route.tab === "prereg" && <PreregView data={data} plan={plan} profile={profile} shortlist={shortlist} hide={hide} query={route.query ?? ""} onDetails={openDetails} />}
        {data && route.tab === "nptel" && <NptelView data={data} query={route.query ?? ""} />}
        {data && route.tab === "professors" && <ProfessorsView data={data} prof={route.prof} />}
        {data && route.tab === "planner" && <PlannerView data={data} plan={plan} profile={profile} overrides={overrides} hash={hash} onDetails={openDetails} />}
        {data && route.tab === "minors" && <MinorsView data={data} plan={plan} profile={profile} minorId={route.minor} onDetails={openDetails} />}
        {data && route.tab === "compare" && <CompareView data={data} plan={plan} profile={profile} compare={compare} codes={route.codes} onDetails={openDetails} />}
        {data && route.tab === "about" && <AboutView data={data} pwa={pwa} />}
      </main>

      {compare.codes.length > 0 && route.tab !== "compare" && (
        <div className="cmpbar" role="region" aria-label="Courses to compare">
          <span>
            Compare: <b>{compare.codes.join(", ")}</b>
          </span>
          <a className="btn btn--small" href={href({ tab: "compare", codes: compare.codes })}>
            Open
          </a>
          <button type="button" className="link" onClick={compare.clear}>
            Clear
          </button>
        </div>
      )}
      <UndoToast last={hide.last} onDismiss={hide.dismiss} />
      {data && <ProfileDrawer data={data} profile={profile} open={details} onClose={() => setDetails(false)} />}

      {meta && data && (
        <footer className="foot">
          <Disclaimer data={data} />
          <p>
            From ASC ({meta.sources.join(", ")}), collected {fmtDate(meta.updated)}.
            {data.grades.meta.semesters.length ? ` Grading statistics cover ${data.grades.meta.semesters.at(-1)} to ${data.grades.meta.semesters[0]}.` : ""}{" "}
            <a href={href({ tab: "about" })}>About, privacy and what changed</a>
            {pwa.canInstall && (
              <>
                {" · "}
                <button type="button" className="link" onClick={pwa.install}>
                  Install app
                </button>
              </>
            )}
          </p>
          <p>Made by Rudra</p>
        </footer>
      )}
    </div>
  );
}
