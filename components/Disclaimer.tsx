import type { Data } from "@/lib/data";

export const REPO = "https://github.com/Tommy-Sheth/Courses-Spring-27";

/** Link to the "Report a mistake" issue form, with only a course code filled in (never anything about the student). */
export function reportUrl(course?: string, title?: string) {
  const q = new URLSearchParams({ template: "mistake.yml" });
  if (title || course) q.set("title", title ?? `Mistake: ${course}`);
  if (course) q.set("course", course);
  return `${REPO}/issues/new?${q}`;
}

const fmtDate = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  return isNaN(+d) ? iso : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};
export { fmtDate };

/** Our own disclaimer. Short form for the footer and panels, full form for the About page. */
export function Disclaimer({ data, full = false }: { data?: Data | null; full?: boolean }) {
  const asc = data?.catalog.meta.updated;
  const minors = data?.minors?.meta.deptChecked ?? data?.minors?.meta.checked;
  return (
    <div className={`disclaimer ${full ? "disclaimer--full" : ""}`} role="note">
      <p>
        <b>Unofficial tool, made by students.</b> It is not run or checked by IIT Bombay, ASC, UGAC or SSS.
        {asc ? ` Course data was copied from ASC on ${fmtDate(asc)}` : " Course data was copied from ASC"}
        {minors ? ` and minor baskets from department websites and the SSS Minor Info Guide on ${fmtDate(minors)}` : ""}; both may have changed since, and we may have made mistakes.
      </p>
      <p>
        Eligibility, clash, timetable and minor checks are a guide only. <b>Always check ASC, your department and the official rules yourself</b> before you register, apply or rank.
        We can&apos;t take responsibility for decisions made with this site.
        {full ? "" : " "}
        {!full && (
          <a href={reportUrl(undefined, "Mistake on the site")} target="_blank" rel="noreferrer noopener">
            Report a mistake
          </a>
        )}
      </p>
    </div>
  );
}
