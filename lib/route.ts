"use client";
import { useEffect, useState } from "react";

export type Route =
  | { tab: "courses"; code?: string; slot?: string }
  | { tab: "professors"; prof?: string }
  | { tab: "planner" };

export function parseHash(hash: string): Route {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const parts = path.split("/").map(decodeURIComponent);
  const q = new URLSearchParams(query);
  if (parts[0] === "professors") return { tab: "professors", prof: parts[1] || undefined };
  if (parts[0] === "planner") return { tab: "planner" };
  return { tab: "courses", code: parts[1] || undefined, slot: q.get("slot") || undefined };
}

export function href(r: Route) {
  if (r.tab === "professors") return `#/professors${r.prof ? "/" + encodeURIComponent(r.prof) : ""}`;
  if (r.tab === "planner") return "#/planner";
  const q = r.slot ? `?slot=${encodeURIComponent(r.slot)}` : "";
  return `#/courses${r.code ? "/" + encodeURIComponent(r.code) : ""}${q}`;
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
