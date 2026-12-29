/** Course-list filters and how they are written into the link. */
export type Sort = "code" | "name" | "mean" | "size" | "fail" | "lastmean" | "lastfail";

export type Filters = {
  q: string;
  depts: string[];
  level: string;
  type: string;
  cat: string;
  fams: string[];
  slot: string;
  fits: boolean;
  graded: boolean;
  noadv: boolean;
  can: boolean;
  prereg: boolean;
  minor: string;
  sort: Sort;
};

export const NO_FILTERS: Filters = { q: "", depts: [], level: "", type: "", cat: "", fams: [], slot: "", fits: false, graded: false, noadv: false, can: false, prereg: false, minor: "", sort: "code" };

const SORTS: Sort[] = ["code", "name", "mean", "size", "fail", "lastmean", "lastfail"];

export function parseFilters(p: URLSearchParams): Filters {
  const sort = p.get("sort") as Sort;
  return {
    q: p.get("q") ?? "",
    depts: p.getAll("dept"),
    level: p.get("level") ?? "",
    type: p.get("type") ?? "",
    cat: p.get("cat") ?? "",
    fams: p.getAll("fam"),
    slot: p.get("slot") ?? "",
    fits: p.get("fits") === "1",
    graded: p.get("graded") === "1",
    noadv: p.get("noadv") === "1",
    can: p.get("can") === "1",
    prereg: p.get("prereg") === "1",
    minor: p.get("minor") ?? "",
    sort: SORTS.includes(sort) ? sort : "code",
  };
}

export function serializeFilters(f: Filters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q.trim());
  f.depts.forEach((d) => p.append("dept", d));
  if (f.level) p.set("level", f.level);
  if (f.type) p.set("type", f.type);
  if (f.cat) p.set("cat", f.cat);
  f.fams.forEach((x) => p.append("fam", x));
  if (f.slot) p.set("slot", f.slot);
  if (f.fits) p.set("fits", "1");
  if (f.graded) p.set("graded", "1");
  if (f.noadv) p.set("noadv", "1");
  if (f.can) p.set("can", "1");
  if (f.prereg) p.set("prereg", "1");
  if (f.minor) p.set("minor", f.minor);
  if (f.sort !== "code") p.set("sort", f.sort);
  return p;
}

export const anyFilter = (f: Filters) => serializeFilters({ ...f, sort: "code" }).toString() !== "";

/* ---------- Pre-registration tab */
export type PSort = "code" | "name" | "seats" | "mean" | "lastmean";
export type PFilters = { group: string; q: string; depts: string[]; can: boolean; fits: boolean; listed: boolean; sort: PSort };
export const NO_PFILTERS: PFilters = { group: "", q: "", depts: [], can: false, fits: false, listed: false, sort: "code" };

export function parsePFilters(p: URLSearchParams): PFilters {
  const sort = p.get("sort") as PSort;
  return {
    group: p.get("g") ?? "",
    q: p.get("q") ?? "",
    depts: p.getAll("dept"),
    can: p.get("can") === "1",
    fits: p.get("fits") === "1",
    listed: p.get("short") === "1",
    sort: ["code", "name", "seats", "mean", "lastmean"].includes(sort) ? sort : "code",
  };
}

export function serializePFilters(f: PFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.group) p.set("g", f.group);
  if (f.q.trim()) p.set("q", f.q.trim());
  f.depts.forEach((d) => p.append("dept", d));
  if (f.can) p.set("can", "1");
  if (f.fits) p.set("fits", "1");
  if (f.listed) p.set("short", "1");
  if (f.sort !== "code") p.set("sort", f.sort);
  return p;
}
