"use client";
import type { Data } from "@/lib/data";
import type { usePwa } from "@/lib/pwa";
import { href } from "@/lib/route";
import { Disclaimer, fmtDate, REPO, reportUrl } from "./Disclaimer";

/** About: the disclaimer in full, where the data comes from, what changed, privacy, offline app, reporting. */
export function AboutView({ data, pwa }: { data: Data; pwa: ReturnType<typeof usePwa> }) {
  const meta = data.catalog.meta;
  const ch = data.changes;
  const md = data.minors?.meta;
  const fresh = ch && ch.from && ch.from !== ch.to;
  return (
    <article className="about">
      <h2>About this site</h2>
      <Disclaimer data={data} full />

      <section id="changes">
        <h3>What changed in the last refresh</h3>
        {!ch || !fresh ? (
          <p className="muted">
            Nothing to compare yet: the course data was collected once, on {fmtDate(meta.updated)}. After the next refresh from ASC, new and dropped courses, slot, professor,
            venue and seat changes will be listed here.
          </p>
        ) : ch.added.length + ch.removed.length + ch.changed.length + ch.seats.length === 0 ? (
          <p className="muted">
            No changes between {fmtDate(ch.from)} and {fmtDate(ch.to)}.
          </p>
        ) : (
          <>
            <p className="muted">
              Between {fmtDate(ch.from)} and {fmtDate(ch.to)}:
            </p>
            {ch.added.length > 0 && (
              <>
                <h4>New courses ({ch.added.length})</h4>
                <ul className="links">
                  {ch.added.map(([c, n]) => (
                    <li key={c}>
                      <a href={href({ tab: "courses", code: c })}>
                        <b>{c}</b> {n}
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {ch.removed.length > 0 && (
              <>
                <h4>No longer listed ({ch.removed.length})</h4>
                <ul className="links">
                  {ch.removed.map(([c, n]) => (
                    <li key={c}>
                      <b>{c}</b> {n}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {ch.changed.length > 0 && (
              <>
                <h4>Changed ({ch.changed.length})</h4>
                <table className="mini">
                  <tbody>
                    {ch.changed.flatMap(([c, n, what]) =>
                      what.map(([field, a, b], i) => (
                        <tr key={c + field}>
                          <td>{i === 0 ? <a href={href({ tab: "courses", code: c })}>{c}</a> : ""}</td>
                          <td>{field}</td>
                          <td className="muted">{a || "–"}</td>
                          <td>→ {b || "–"}</td>
                        </tr>
                      )),
                    )}
                  </tbody>
                </table>
              </>
            )}
            {ch.seats.length > 0 && (
              <>
                <h4>Pre-registration seats</h4>
                <ul className="links">
                  {ch.seats.map(([g, c, n, a, b]) => (
                    <li key={g + c}>
                      <b>{c}</b> {n} ({g}): {a ?? "–"} → {b ?? "–"}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </section>

      <section>
        <h3>Where the data comes from</h3>
        <ul>
          <li>
            Running courses, slots, sections, restrictions and grading statistics: ASC ({meta.sources.join(", ")}), collected {fmtDate(meta.updated)}. Grades cover{" "}
            {data.grades.meta.semesters.at(-1)} to {data.grades.meta.semesters[0]}.
          </li>
          {data.prereg && (
            <li>
              Pre-registration criteria: ASC, {data.prereg.meta.semester} round, collected {fmtDate(data.prereg.meta.updated)}
              {data.prereg.meta.closes ? ` (round closing time: ${data.prereg.meta.closes})` : ""}.
            </li>
          )}
          {md && (
            <li>
              Minor baskets: each department&apos;s own minor page where it has one (read {fmtDate(md.deptChecked ?? md.checked)}), and the{" "}
              <a href={md.url} target="_blank" rel="noreferrer noopener">
                {md.title}
              </a>{" "}
              by {md.by} (read {fmtDate(md.checked)}) where it doesn&apos;t. Each minor&apos;s page lists its sources and says where they disagree.
              The guide&apos;s note: “{md.theirDisclaimer}”
            </li>
          )}
          <li>Course descriptions and reading lists: ASC&apos;s course syllabus pages. Each course page shows when ASC last changed its page; some are years old.</li>
          <li>Slot times: the institute slot grid, used where ASC gives no exact meeting times.</li>
        </ul>
      </section>

      <section>
        <h3>Privacy</h3>
        <ul>
          <li>Your details, minors, plan, shortlist, hidden courses, comparisons and manual edits stay in this browser. They are never put in a link (a shared plan link carries only course codes), and the site has no server to send them to.</li>
          <li>No student data is published: grades are counts per course, and classes with fewer than {data.grades.meta.minClass ?? 5} students show no grades at all.</li>
          <li>The site makes no requests to anyone else: no analytics, no outside fonts.</li>
        </ul>
      </section>

      <section>
        <h3>Use it offline</h3>
        <p>
          After one visit the site works without a connection, showing the copy saved on your device.
          {pwa.canInstall ? " You can also install it as an app:" : " To keep it on your home screen: on Android, open the browser menu and choose Install app or Add to Home screen; on iPhone, tap Share, then Add to Home Screen."}
        </p>
        {pwa.canInstall && (
          <button type="button" className="btn" onClick={pwa.install}>
            Install Course Finder
          </button>
        )}
        {pwa.installed && <p className="muted">Installed on this device.</p>}
      </section>

      <section>
        <h3>Found a mistake?</h3>
        <p>
          <a href={reportUrl(undefined, "Mistake on the site")} target="_blank" rel="noreferrer noopener">
            Report it on GitHub
          </a>{" "}
          with the course code and what ASC or your department says. Please don&apos;t include your roll number, CPI or other personal details. The code is open:{" "}
          <a href={REPO} target="_blank" rel="noreferrer noopener">
            {REPO.replace("https://", "")}
          </a>
          .
        </p>
      </section>
    </article>
  );
}
