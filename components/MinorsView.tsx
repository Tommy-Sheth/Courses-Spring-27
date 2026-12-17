"use client";
import { useMemo } from "react";
import type { Data } from "@/lib/data";
import { minorProgress, needText } from "@/lib/minors";
import type { usePlan } from "@/lib/plan";
import type { useProfile } from "@/lib/profile";
import { href } from "@/lib/route";
import { slotLabel } from "@/lib/slots";
import type { Minor } from "@/lib/types";
import { fmtDate, reportUrl } from "./Disclaimer";

type Plan = ReturnType<typeof usePlan>;
type ProfileApi = ReturnType<typeof useProfile>;

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** The minors a course counts toward, as tags (course page, compare). */
export function CountsToward({ data, code }: { data: Data; code: string }) {
  const list = data.minorsByCode.get(code) ?? [];
  if (!list.length) return null;
  return (
    <p className="counts">
      <span className="counts__label">In minor baskets:</span>
      {list.map(({ minor, basket }) => (
        <a
          key={minor.id}
          className="tag tag--minor"
          href={href({ tab: "minors", minor: minor.id })}
          title={basket.name}
        >
          {minor.name.replace(/ \(.*\)$/, "")}
        </a>
      ))}
    </p>
  );
}

/** Planner: how the plan moves the student's minors along. */
export function MinorProgressSummary({
  data,
  plan,
  profile,
}: {
  data: Data;
  plan: Plan;
  profile: ProfileApi;
}) {
  const mine = (profile.profile.minors ?? [])
    .map((id) => data.minors?.minors.find((m) => m.id === id))
    .filter((m): m is Minor => !!m);
  if (!mine.length) return null;
  return (
    <section className="minorsum" aria-label="Your minors">
      <h3>Your minors</h3>
      <ul>
        {mine.map((m) => {
          const p = minorProgress(
            m,
            data,
            profile.profile.done,
            plan.plan.map((x) => x.code),
          );
          return (
            <li key={m.id}>
              <a href={href({ tab: "minors", minor: m.id })}>
                <b>{m.name}</b>
              </a>
              <span>
                {p.done.length} done
                {p.planned.length
                  ? `, ${p.planned.length} in this plan (${p.planned.join(", ")})`
                  : ""}
                {m.courses ? ` of ${m.courses} courses` : ""}
              </span>
              {p.warnings.map((w) => (
                <small key={w} className="warn">
                  {w}
                </small>
              ))}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function MinorsView({
  data,
  plan,
  profile,
  minorId,
  onDetails,
}: {
  data: Data;
  plan: Plan;
  profile: ProfileApi;
  minorId?: string;
  onDetails: () => void;
}) {
  const md = data.minors;
  const mine = profile.profile.minors ?? [];
  const list = useMemo(
    () => [...(md?.minors ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [md],
  );
  if (!md)
    return (
      <p className="empty">
        Minor data isn&apos;t loaded. Run npm run build:data.
      </p>
    );
  const m = list.find((x) => x.id === minorId) ?? null;
  const minorRound = new Map(
    (data.prereg?.groups.find((g) => g.id === "minor")?.courses ?? []).map(
      (c) => [c.code, c],
    ),
  );
  const toggleMine = (id: string) =>
    profile.update({
      minors: mine.includes(id) ? mine.filter((x) => x !== id) : [...mine, id],
    });

  return (
    <div className={`minors ${m ? "minors--open" : ""}`}>
      <aside className="minors__list" aria-label="Minors">
        <h2>Minors</h2>
        <p className="fine">
          {list.length} minors from the{" "}
          <a href={md.meta.url} target="_blank" rel="noreferrer noopener">
            {md.meta.title}
          </a>{" "}
          by {md.meta.by}, checked {fmtDate(md.meta.checked)}.
        </p>
        <ul>
          {list.map((x) => (
            <li key={x.id}>
              <a
                href={href({ tab: "minors", minor: x.id })}
                aria-current={x.id === m?.id ? "page" : undefined}
              >
                <span>{x.name}</span>
                <small>{x.offeredBy}</small>
              </a>
              {mine.includes(x.id) && <span className="tag">Yours</span>}
            </li>
          ))}
        </ul>
        <div className="minors__notes">
          {md.meta.notes.map((n) => (
            <p key={n} className="fine">
              <b>Note:</b> {n}
            </p>
          ))}
          <p className="fine">
            Reviews:{" "}
            {md.meta.reviews.map((r, i) => (
              <span key={r.url}>
                {i > 0 && " · "}
                <a href={r.url} target="_blank" rel="noreferrer noopener">
                  {r.name}
                </a>
              </span>
            ))}
          </p>
        </div>
      </aside>

      <section className="minors__main">
        {!m ? (
          <div className="minors__intro">
            <h2>Pick a minor</h2>
            <p>
              Each minor shows its rules, every basket course, which of them run
              in {data.catalog.meta.semester} and which are in ASC&apos;s minor
              pre-registration round.
            </p>
            <p>
              Mark the minors you&apos;re doing to see your progress here and in
              the planner. It uses the courses you&apos;ve passed (My details)
              and your plan.
            </p>
            <div className="sourcebox">
              <p>
                <b>From the guide&apos;s authors ({md.meta.by}):</b> “
                {md.meta.theirDisclaimer}”
              </p>
            </div>
          </div>
        ) : (
          <MinorDetail
            key={m.id}
            m={m}
            data={data}
            plan={plan}
            profile={profile}
            mine={mine.includes(m.id)}
            onToggle={() => toggleMine(m.id)}
            minorRound={minorRound}
            onDetails={onDetails}
          />
        )}
      </section>
    </div>
  );
}

function MinorDetail({
  m,
  data,
  plan,
  profile,
  mine,
  onToggle,
  minorRound,
  onDetails,
}: {
  m: Minor;
  data: Data;
  plan: Plan;
  profile: ProfileApi;
  mine: boolean;
  onToggle: () => void;
  minorRound: Map<string, { seats: number | null; name: string }>;
  onDetails: () => void;
}) {
  const md = data.minors!;
  const prog = minorProgress(
    m,
    data,
    profile.profile.done,
    plan.plan.map((x) => x.code),
  );
  const sem = data.catalog.meta.semester ?? "this semester";
  const runningCount = new Set(
    m.baskets
      .flatMap((b) => b.items.flatMap((i) => i.codes))
      .filter((c) => data.byCode.has(c)),
  ).size;

  return (
    <article className="minor">
      <nav className="crumbs" aria-label="Breadcrumb">
        <a href={href({ tab: "minors" })}>Minors</a> <span aria-hidden>›</span>{" "}
        <span>{m.name}</span>
      </nav>
      <header className="minor__head">
        <h2>{m.name}</h2>
        <p className="muted">{m.offeredBy}</p>
        <p className="minor__facts">
          <span>
            Credits <b>{m.credits}</b>
          </span>
          {m.courses ? (
            <span>
              Courses <b>{m.courses}</b>
            </span>
          ) : null}
          <span>
            Running in {sem} <b>{runningCount}</b> basket {runningCount === 1 ? "course" : "courses"}
          </span>
        </p>
        <div className="minor__actions">
          <label className="check">
            <input type="checkbox" checked={mine} onChange={onToggle} />
            I&apos;m doing this minor
          </label>
          <a href={m.doc} target="_blank" rel="noreferrer noopener">
            SSS document
          </a>
          <a
            href={reportUrl(undefined, `Mistake in the ${m.name} minor`)}
            target="_blank"
            rel="noreferrer noopener"
          >
            Report a mistake
          </a>
        </div>
      </header>

      {mine && (
        <div className="minor__progress">
          <p>
            <b>Your progress:</b> {prog.done.length}{" "}
            {prog.done.length === 1 ? "course" : "courses"} done
            {prog.planned.length ? `, ${prog.planned.length} in your plan` : ""}
            {m.courses ? ` of ${m.courses}` : ""};{" "}
            {prog.creditsDone + prog.creditsPlanned} of {m.credits} credits
            {prog.unknownCredits
              ? ` (credits unknown for ${prog.unknownCredits})`
              : ""}
            .
          </p>
          {profile.profile.done.length === 0 && (
            <p className="fine">
              <button type="button" className="link" onClick={onDetails}>
                Add the courses you&apos;ve passed
              </button>{" "}
              to count them.
            </p>
          )}
          {prog.warnings.map((w) => (
            <p key={w} className="warn">
              {w}
            </p>
          ))}
        </div>
      )}

      <section className="minor__rules">
        <h3>Rules</h3>
        <ul>
          {m.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </section>

      {m.issues && m.issues.length > 0 && (
        <section className="warnbox">
          <h3>Check with the department</h3>
          <p className="fine">
            These don&apos;t add up in the guide or against ASC:
          </p>
          <ul>
            {m.issues.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
      )}

      {prog.baskets.map(({ basket: b, rows, ok }) => (
        <section key={b.id} className="basket">
          <header className="basket__head">
            <h3>{b.name}</h3>
            <span className="basket__need">
              {needText(b)}
              {b.sem ? ` · ${b.sem}` : ""}
              {mine && (b.all || b.min != null || b.minCredits != null)
                ? ok
                  ? " · met"
                  : ""
                : ""}
            </span>
          </header>
          {b.note && <p className="fine">{b.note}</p>}
          {b.external && (
            <p className="fine">
              See{" "}
              <a
                href={b.external.url}
                target="_blank"
                rel="noreferrer noopener"
              >
                {b.external.name}
              </a>
              .
            </p>
          )}
          {rows.length > 0 && (
            <div className="scrollx">
              <table className="sections basket__table">
                <thead>
                  <tr>
                    <th>Course</th>
                    <th>Name</th>
                    <th>Credits</th>
                    <th>{sem}</th>
                    <th>
                      <span className="sr">Plan</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const live = r.item.codes
                      .map((c) => data.byCode.get(c))
                      .find(Boolean);
                    const round = r.item.codes
                      .map((c) => minorRound.get(c))
                      .find(Boolean);
                    const inPlan = plan.has(r.code);
                    return (
                      <tr
                        key={r.item.codes.join("/")}
                        className={r.state ? `is-${r.state}` : ""}
                      >
                        <td className="basket__code">
                          {live ? (
                            <a href={href({ tab: "courses", code: live.code })}>
                              {r.item.codes.join(" / ")}
                            </a>
                          ) : (
                            r.item.codes.join(" / ")
                          )}
                          {r.state && (
                            <span className={`state state--${r.state}`}>
                              {r.state === "done"
                                ? "Done"
                                : r.state === "waived"
                                  ? "Waived"
                                  : "Planned"}
                            </span>
                          )}
                        </td>
                        <td>
                          {r.item.name || live?.name || ""}
                          {live &&
                            r.item.name &&
                            norm(live.name) !== norm(r.item.name) && (
                              <small className="muted">
                                {" "}
                                (ASC: {live.name})
                              </small>
                            )}
                          {r.item.when && (
                            <small className="muted"> · {r.item.when}</small>
                          )}
                        </td>
                        <td>{r.credits ?? "–"}</td>
                        <td>
                          {live ? (
                            <>
                              Slot{" "}
                              {slotLabel([
                                ...new Set(
                                  live.sections.flatMap((s) => s.slots),
                                ),
                              ])}
                              {round && (
                                <span className="tag">
                                  Minor round
                                  {round.seats ? `, ${round.seats} seats` : ""}
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="muted">Not running</span>
                          )}
                        </td>
                        <td>
                          {live && (
                            <button
                              type="button"
                              className={`add add--inline ${inPlan ? "add--on" : ""}`}
                              onClick={() => plan.toggle(live.code)}
                              aria-label={
                                inPlan
                                  ? `Remove ${live.code} from plan`
                                  : `Add ${live.code} to plan`
                              }
                            >
                              {inPlan ? "✓" : "+"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}

      {m.ascExtra.length > 0 && (
        <section className="basket">
          <header className="basket__head">
            <h3>Also in ASC&apos;s {sem} minor round</h3>
          </header>
          <p className="fine">
            ASC offers these {m.prefixes.join("/")} courses with the M tag this
            semester, but the guide&apos;s basket doesn&apos;t list them. Check
            with the department whether they count.
          </p>
          <ul className="links">
            {m.ascExtra.map(([code, name]) => (
              <li key={code}>
                <a href={href({ tab: "courses", code })}>
                  <b>{code}</b> {name}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="sourcebox">
        <p>
          Source:{" "}
          <a href={m.doc} target="_blank" rel="noreferrer noopener">
            {m.name} minor document
          </a>{" "}
          in the{" "}
          <a href={md.meta.url} target="_blank" rel="noreferrer noopener">
            {md.meta.title}
          </a>
          , {md.meta.by}, checked {fmtDate(md.meta.checked)}. Their note: “
          {md.meta.theirDisclaimer}”
        </p>
      </div>
    </article>
  );
}
