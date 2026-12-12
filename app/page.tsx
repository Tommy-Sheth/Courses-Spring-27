"use client";
import { useEffect, useState } from "react";
import { CoursesView } from "@/components/CoursesView";
import { PlannerView } from "@/components/PlannerView";
import { PreregView } from "@/components/PreregView";
import { ProfessorsView } from "@/components/ProfessorsView";
import { ProfileDrawer } from "@/components/ProfileDrawer";
import { UndoToast } from "@/components/Hide";
import { useData } from "@/lib/data";
import { useHidden } from "@/lib/hidden";
import { usePlan } from "@/lib/plan";
import { useProfile } from "@/lib/profile";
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

export default function Page() {
  const { data, error } = useData();
  const { route, hash } = useRoute();
  const plan = usePlan();
  const profile = useProfile();
  const shortlist = useShortlist();
  const hide = useHidden();
  const [details, setDetails] = useState(false);
  const openDetails = () => setDetails(true);
  const { theme, flip } = useTheme();

  const credits = data ? plan.plan.reduce((s, p) => s + (data.byCode.get(p.code)?.credits ?? 0), 0) : 0;
  const meta = data?.catalog.meta;

  return (
    <div className="app">
      <header className="top">
        <div className="top__brand">
          <a href={href({ tab: "courses" })} className="wordmark">
            Course Finder
          </a>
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

      <main className="main">
        {error && <p className="empty">Couldn&apos;t load the course data ({error}). Run npm run build:data, then reload.</p>}
        {!data && !error && <p className="loading">Loading courses…</p>}
        {data && route.tab === "courses" && <CoursesView data={data} plan={plan} profile={profile} hide={hide} code={route.code} query={route.query ?? ""} onDetails={openDetails} />}
        {data && route.tab === "prereg" && <PreregView data={data} plan={plan} profile={profile} shortlist={shortlist} hide={hide} query={route.query ?? ""} onDetails={openDetails} />}
        {data && route.tab === "professors" && <ProfessorsView data={data} prof={route.prof} />}
        {data && route.tab === "planner" && <PlannerView data={data} plan={plan} hash={hash} />}
      </main>

      <UndoToast last={hide.last} onDismiss={hide.dismiss} />
      {data && <ProfileDrawer data={data} profile={profile} open={details} onClose={() => setDetails(false)} />}

      {meta && data && (
        <footer className="foot">
          From ASC ({meta.sources.join(", ")}), collected {meta.updated}.
          {data.grades.meta.semesters.length ? ` Grading statistics cover ${data.grades.meta.semesters.at(-1)} to ${data.grades.meta.semesters[0]}.` : ""} Unofficial and
          for personal planning; check ASC before you register.
        </footer>
      )}
    </div>
  );
}
