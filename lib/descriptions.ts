"use client";
import { useEffect, useState } from "react";
import type { CourseText, Descriptions } from "./types";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
let pending: Promise<Descriptions | null> | null = null;

/** descriptions.json is about 1 MB, so it is fetched only when a course page first needs it, then kept. */
export function loadDescriptions() {
  pending ??= fetch(`${BASE}/data/descriptions.json`, { cache: "no-cache" })
    .then((r) => (r.ok ? (r.json() as Promise<Descriptions>) : null))
    .catch(() => {
      pending = null;
      return null;
    });
  return pending;
}

export function useCourseText(code: string) {
  const [state, setState] = useState<{ code: string; text: CourseText | null; fetched: string | null; done: boolean }>({ code, text: null, fetched: null, done: false });
  useEffect(() => {
    let live = true;
    loadDescriptions().then((all) => {
      if (live) setState({ code, text: all?.courses[code] ?? null, fetched: all?.meta.fetched ?? null, done: true });
    });
    return () => {
      live = false;
    };
  }, [code]);
  return state.code === code ? state : { code, text: null, fetched: null, done: false };
}
