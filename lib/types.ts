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
};

export type Grades = {
  meta: { updated: string; semesters: string[] };
  offerings: Offering[];
};

export type Professor = {
  key: string;
  name: string;
  depts: string[];
  teachingNow: string[];
  offerings: Offering[];
};

/** A course in the plan. `section` indexes Course.sections. */
export type PlanItem = { code: string; section: number };
