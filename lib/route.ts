"use client";
import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Hash routes. Filters live in the query part (#/courses?dept=…&fam=L) so a filtered list
 * can be shared. Nothing about the student (their details, plan or shortlist) ever goes here.
 */
export type Route =
  | { tab: "courses"; code?: string; query?: string; slot?: string }
  | { tab: "professors"; prof?: string }
  | { tab: "planner" }
  | { tab: "prereg"; query?: string }
  | { tab: "nptel"; query?: string }
  | { tab: "minors"; minor?: string }
  | { tab: "compare"; codes?: string[] }
  | { tab: "about" };

export function parseHash(hash: string): Route {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const parts = path.split("/").map(decodeURIComponent);
  if (parts[0] === "professors") return { tab: "professors", prof: parts[1] || undefined };
  if (parts[0] === "planner") return { tab: "planner" };
  if (parts[0] === "prereg") return { tab: "prereg", query };
  if (parts[0] === "nptel") return { tab: "nptel", query };
  if (parts[0] === "minors") return { tab: "minors", minor: parts[1] || undefined };
  if (parts[0] === "compare") return { tab: "compare", codes: new URLSearchParams(query).getAll("c").slice(0, 3) };
  if (parts[0] === "about") return { tab: "about" };
  return { tab: "courses", code: parts[1] || undefined, query };
}

export function href(r: Route) {
  if (r.tab === "professors") return `#/professors${r.prof ? "/" + encodeURIComponent(r.prof) : ""}`;
  if (r.tab === "planner") return "#/planner";
  if (r.tab === "prereg") return `#/prereg${r.query ? "?" + r.query : ""}`;
  if (r.tab === "nptel") return `#/nptel${r.query ? "?" + r.query : ""}`;
  if (r.tab === "minors") return `#/minors${r.minor ? "/" + encodeURIComponent(r.minor) : ""}`;
  if (r.tab === "about") return "#/about";
  if (r.tab === "compare") {
    const q = new URLSearchParams();
    (r.codes ?? []).forEach((c) => q.append("c", c));
    const qs = q.toString();
    return `#/compare${qs ? "?" + qs : ""}`;
  }
  const q = new URLSearchParams(r.query ?? "");
  if (r.slot) q.set("slot", r.slot);
  const qs = q.toString();
  return `#/courses${r.code ? "/" + encodeURIComponent(r.code) : ""}${qs ? "?" + qs : ""}`;
}

export function go(r: Route) {
  window.location.hash = href(r);
}

export function useRoute() {
  const [route, setRoute] = useState<Route>({ tab: "courses" });
  const [hash, setHash] = useState("");
  useEffect(() => {
    const on = () => {
      setHash(window.location.hash);
      setRoute(parseHash(window.location.hash));
    };
    on();
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return { route, hash };
}

/**
 * Component state mirrored into the hash query. Edits replace the current history entry
 * (no back-button spam); a query arriving from outside (a shared link, Back) is read in.
 */
export function useHashQuery<T>(query: string, parse: (q: URLSearchParams) => T, serialize: (v: T) => URLSearchParams, base: string) {
  const [state, setState] = useState<T>(() => parse(new URLSearchParams(query)));
  const written = useRef(query);
  useEffect(() => {
    // Read the link whenever it changes from outside (a pasted link, Back, a link without filters).
    // Compare with the hash itself, not the parsed route: "#/courses/X" and "#/courses" both have an empty query.
    const tab = parseHash(base).tab;
    const sync = () => {
      if (parseHash(window.location.hash).tab !== tab) return;
      const q = window.location.hash.split("?")[1] ?? "";
      if (q === written.current) return;
      written.current = q;
      setState(parse(new URLSearchParams(q)));
    };
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [parse, base]);
  const qs = useMemo(() => serialize(state).toString(), [state, serialize]);
  useEffect(() => {
    if (qs === written.current) return;
    written.current = qs;
    const [cur] = window.location.hash.split("?");
    const path = cur && cur !== "#" && cur !== "#/" ? cur : base;
    const next = `${window.location.pathname}${window.location.search}${path}${qs ? "?" + qs : ""}`;
    window.history.replaceState(window.history.state, "", next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qs]);
  return [state, setState, qs] as const;
}
