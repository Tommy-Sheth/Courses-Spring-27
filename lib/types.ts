/** One meeting of a section: day, slot code, start/end "HH:MM", venue. */
export type Meeting = { day: string; slot: string; start: string; end: string; venue?: string };

export type Section = {
  instructors: string[];
  slots: string[]; // slot codes, e.g. ["2A","2B","2C"]
  slotLabel?: string; // ASC's own label, e.g. "2", "L", "X1"
  meetings?: Meeting[]; // exact times from ASC when available
  division?: string;
  limit?: number | null;
  venue?: string;
};

export type Restriction = { batch: string; dept: string; program: string; allow: boolean; overridable: boolean };

export type PreregRule = { max: number | null; allow: string; batch: string; dept: string; programs: string[]; acad: string; lo: string; hi: string };
export type Prereg = { category: string; maxCourse: number | null; rules: PreregRule[] };

export type Course = {
  code: string;
  name: string;
  dept: string;
  credits: number | null;
  type?: string;
  category?: string;
  sections: Section[];
  restrictions?: Restriction[];
  prereg?: Prereg;
  prerequisites?: string;
  equivalents?: string;
  instructorConsent?: string;
  remarks?: string;
  /** Set only on the student's own copy: "edited" changes an ASC course, "added" is a course they made up. Never in the data files. */
  local?: "edited" | "added";
  /** The student's own remark (manual override). */
  myNote?: string;
};

export type Catalog = {
  meta: { semester: string | null; updated: string; sources: string[]; preregSemester?: string | null };
  courses: Course[];
};

/** One past run of a course in a semester, with everyone who taught it that semester. */
export type Offering = {
  code: string;
  name?: string;
  semester: string; // "Autumn 2025"
  semKey: string; // "2025-1"
  instructors: string[];
  counts: Record<string, number>;
  /** Fewer than meta.minClass students: counts are left out so no one's grade can be read off. */
  small?: boolean;
};

export type Grades = {
  meta: { updated: string; semesters: string[]; minClass?: number };
  offerings: Offering[];
};

export type Professor = {
  key: string;
  name: string;
  depts: string[];
  teachingNow: string[];
  offerings: Offering[];
};

/**
 * A course in the plan. `section` indexes Course.sections.
 * role: "fixed" = must take, this section (core courses); "must" = must take, any section; "maybe" = only if it fits.
 */
export type Role = "fixed" | "must" | "maybe";
export type PlanItem = { code: string; section: number; role?: Role };

/* ---------- minors (department pages, the SSS Minor Info Guide and ASC; data/source/minors.json) */

/** Where an item or basket came from when it isn't in the SSS guide. */
export type MinorSrc = "dept" | "asc";
export type MinorItem = { codes: string[]; name: string; credits?: number; when?: string; tag?: string; src?: MinorSrc };
export type MinorSource = { kind: "dept" | "sss" | "asc"; name: string; url?: string; note?: string };
export type MinorBasket = {
  id: string;
  name: string;
  /** every item is required */
  all?: boolean;
  min?: number;
  max?: number;
  minCredits?: number;
  maxCredits?: number;
  sem?: "Autumn" | "Spring";
  note?: string;
  external?: { name: string; url: string };
  src?: MinorSrc;
  items: MinorItem[];
};
export type Minor = {
  id: string;
  name: string;
  offeredBy: string;
  prefixes: string[];
  /** its SSS guide document, when the guide has this minor */
  doc?: string;
  /** first one decides the rules and baskets */
  sources: MinorSource[];
  /** false: not in the SSS guide */
  guide?: boolean;
  credits: number;
  courses?: number;
  electives?: number;
  rules: string[];
  baskets: MinorBasket[];
  oneOf?: string[][];
  waivers?: Record<string, string[]>;
  mentions?: string[];
  issues?: string[];
  /** where the department page, the SSS guide and ASC disagree, and which we followed */
  disagree?: string[];
  /** SSS guide codes left out on purpose (see disagree) */
  dropped?: string[];
  /** codes not in the SSS guide inside items that also have guide codes */
  added?: string[];
  /** courses in ASC's minor pre-registration round from this minor's department that the basket doesn't list */
  ascExtra: [string, string][];
};
export type MinorsData = {
  meta: {
    /** the SSS guide */
    title: string;
    by: string;
    url: string;
    checked: string;
    theirDisclaimer: string;
    /** when the department pages were read */
    deptChecked?: string;
    /** how the sources are combined */
    approach?: string;
    notes: string[];
    reviews: { name: string; url: string }[];
  };
  minors: Minor[];
};

/* ---------- what changed between two data refreshes */
export type Changes = {
  from: string | null;
  to: string;
  semester: string;
  added: [string, string][];
  removed: [string, string][];
  changed: [string, string, [string, string, string][]][];
  /** [round, code, name, seats before, seats now] */
  seats: [string, string, string, number | null, number | null][];
};

/* ---------- pre-registration (ASC portal) */

/** One line of "Who can apply": every field that is present must match. */
export type WhoMatch = { program?: string; dept?: string; batch?: string };
/** High-demand courses: "Everyone", "Only: …" or "Everyone except: …", optionally per section. */
export type WhoRule = { mode: "all" | "only" | "except"; match: WhoMatch[]; section?: string };
/** HASMED / Minor rounds. Empty list = "All". */
export type RoundRule = { allow: boolean; batches: string[]; depts: string[]; programs: string[]; standing: number[]; cpi: [number, number]; seats: number | null };

export type PreregCourse = { code: string; name: string; seats: number | null; who?: WhoRule[]; rules?: RoundRule[] };
export type PreregGroup = { id: string; name: string; how: "apply" | "rank"; courses: PreregCourse[] };
export type PreregData = {
  meta: { round: string; semester: string; closes: string | null; updated: string };
  groups: PreregGroup[];
};

/** What a student tells the site about themselves. Kept in this browser only. */
/** minors: ids of minors the student is doing (for progress). */
export type Profile = { program: string; dept: string; batch: string; standing: string; cpi: string; done: string[]; minors?: string[] };

/* ---------- course descriptions (ASC Course Syllabus pages) */

export type CourseText = {
  /** description */
  d?: string;
  /** texts and references */
  r?: string;
  /** ASC marks it a half-semester course */
  half?: boolean;
  /** when ASC last changed the syllabus page, ISO date */
  updated?: string;
};
export type Descriptions = { meta: { source: string; fetched: string | null }; courses: Record<string, CourseText> };
