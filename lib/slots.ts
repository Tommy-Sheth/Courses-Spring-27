/**
 * IIT Bombay institute slot grid (Academic Office time table, 2026-27).
 * Times are minutes from midnight. Used when ASC gives no exact meeting times
 * for a section, and to draw the background of the week view. Lab times are
 * the ones ASC itself lists in section timetables (L1–L4 and LX 14:00–16:55,
 * L5 and L6 9:30–12:30).
 */
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;
export type Day = 0 | 1 | 2 | 3 | 4;

export type Session = { day: Day; start: number; end: number };
export type SlotDef = { code: string; sessions: Session[]; kind: "lecture" | "lab" | "extra"; approximate?: boolean };

const t = (h: number, m = 0) => h * 60 + m;
const P = {
  e: [t(8), t(9, 25)],
  a: [t(9, 30), t(10, 25)],
  b: [t(10, 35), t(11, 30)],
  c: [t(11, 35), t(12, 30)],
  m1: [t(9, 30), t(10, 55)],
  m2: [t(11, 5), t(12, 30)],
  p1: [t(14), t(15, 25)],
  p2: [t(15, 30), t(16, 55)],
  p3: [t(17, 5), t(18)],
  x1: [t(14), t(14, 55)],
  x2: [t(15), t(15, 55)],
  x3: [t(16), t(16, 55)],
  lab: [t(14), t(16, 55)],
  labAm: [t(9, 30), t(12, 30)],
} as const;

const s = (day: Day, p: readonly [number, number]): Session => ({ day, start: p[0], end: p[1] });

const RAW: Record<string, { sessions: Session[]; kind: SlotDef["kind"]; approximate?: boolean }> = {
  "1A": { sessions: [s(0, P.a)], kind: "lecture" },
  "1B": { sessions: [s(1, P.a)], kind: "lecture" },
  "1C": { sessions: [s(3, P.a)], kind: "lecture" },
  "2A": { sessions: [s(0, P.b)], kind: "lecture" },
  "2B": { sessions: [s(1, P.b)], kind: "lecture" },
  "2C": { sessions: [s(3, P.b)], kind: "lecture" },
  "3A": { sessions: [s(0, P.c)], kind: "lecture" },
  "3B": { sessions: [s(1, P.c)], kind: "lecture" },
  "3C": { sessions: [s(3, P.c)], kind: "lecture" },
  "4A": { sessions: [s(1, P.e)], kind: "lecture" },
  "4B": { sessions: [s(3, P.e)], kind: "lecture" },
  "5A": { sessions: [s(2, P.e)], kind: "lecture" },
  "5B": { sessions: [s(4, P.e)], kind: "lecture" },
  "6A": { sessions: [s(2, P.m1)], kind: "lecture" },
  "6B": { sessions: [s(4, P.m1)], kind: "lecture" },
  "7A": { sessions: [s(2, P.m2)], kind: "lecture" },
  "7B": { sessions: [s(4, P.m2)], kind: "lecture" },
  "8A": { sessions: [s(0, P.p1)], kind: "lecture" },
  "8B": { sessions: [s(3, P.p1)], kind: "lecture" },
  "9A": { sessions: [s(0, P.p2)], kind: "lecture" },
  "9B": { sessions: [s(3, P.p2)], kind: "lecture" },
  "10A": { sessions: [s(1, P.p1)], kind: "lecture" },
  "10B": { sessions: [s(4, P.p1)], kind: "lecture" },
  "11A": { sessions: [s(1, P.p2)], kind: "lecture" },
  "11B": { sessions: [s(4, P.p2)], kind: "lecture" },
  "12A": { sessions: [s(0, P.p3)], kind: "lecture" },
  "12B": { sessions: [s(1, P.p3)], kind: "lecture" },
  "12C": { sessions: [s(3, P.p3)], kind: "lecture" },
  X1: { sessions: [s(2, P.x1)], kind: "extra" },
  X2: { sessions: [s(2, P.x2)], kind: "extra" },
  X3: { sessions: [s(2, P.x3)], kind: "extra" },
  XA: { sessions: [s(2, P.p3)], kind: "extra" },
  XB: { sessions: [s(4, P.p3)], kind: "extra" },
  XE: { sessions: [s(0, P.e)], kind: "extra" },
  L1: { sessions: [s(0, P.lab)], kind: "lab" },
  L2: { sessions: [s(1, P.lab)], kind: "lab" },
  L3: { sessions: [s(3, P.lab)], kind: "lab" },
  L4: { sessions: [s(4, P.lab)], kind: "lab" },
  L5: { sessions: [s(2, P.labAm)], kind: "lab" },
  L6: { sessions: [s(4, P.labAm)], kind: "lab" },
  LX: { sessions: [s(2, P.lab)], kind: "lab" },
};

export const SLOTS: Record<string, SlotDef> = Object.fromEntries(
  Object.entries(RAW).map(([code, v]) => [code, { code, ...v }]),
);

/** Slots drawn as background cells on the week grid. Labs overlap lectures, so they get their own lane. */
export const GRID_SLOTS = Object.values(SLOTS).filter((d) => d.kind !== "lab");
export const LAB_SLOTS = Object.values(SLOTS).filter((d) => d.kind === "lab");

export const DAY_START = t(8);
export const DAY_END = t(18);

const DAY_INDEX: Record<string, Day> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4 };
const hm = (str: string) => {
  const [h, m] = str.split(":").map(Number);
  return h * 60 + (m || 0);
};

export type PlacedSession = Session & { slot: string; venue?: string };
type SectionLike = { slots: string[]; meetings?: { day: string; slot: string; start: string; end: string; venue?: string }[] };

export function sessionsFor(slots: string[]): PlacedSession[] {
  return slots.flatMap((code) => (SLOTS[code]?.sessions ?? []).map((ses) => ({ ...ses, slot: code })));
}

/** Exact meetings from ASC when present; otherwise derived from the institute slot grid. */
export function sectionSessions(sec: SectionLike): PlacedSession[] {
  if (sec.meetings?.length) {
    return sec.meetings
      .filter((m) => m.day in DAY_INDEX)
      .map((m) => ({ day: DAY_INDEX[m.day], start: hm(m.start), end: hm(m.end), slot: m.slot, venue: m.venue }));
  }
  return sessionsFor(sec.slots);
}

export function overlaps(a: Session, b: Session) {
  return a.day === b.day && a.start < b.end && b.start < a.end;
}

export function sectionsClash(a: SectionLike, b: SectionLike) {
  const sa = sectionSessions(a);
  const sb = sectionSessions(b);
  return sa.some((x) => sb.some((y) => overlaps(x, y)));
}

/** ["2A","2B","2C","L1"] → "2, L1";  ["6A","6B"] → "6";  ["1A","1B"] → "1A 1B" */
export function slotLabel(slots: string[]) {
  const groups = new Map<string, string[]>();
  const rest: string[] = [];
  for (const sl of slots) {
    const m = sl.match(/^(\d+)([A-C])$/);
    if (m) groups.set(m[1], [...(groups.get(m[1]) ?? []), m[2]]);
    else if (!rest.includes(sl)) rest.push(sl);
  }
  const parts: string[] = [];
  for (const [n, letters] of [...groups].sort((a, b) => Number(a[0]) - Number(b[0]))) {
    const uniq = [...new Set(letters)].sort();
    const full = ["1", "2", "3", "12"].includes(n) ? 3 : 2;
    parts.push(uniq.length >= full ? n : uniq.map((l) => n + l).join(" "));
  }
  return [...parts, ...rest].join(", ") || "No slot";
}

/** A section's slot for display: its slot codes, or "Custom times" for meetings typed in by hand. */
export function sectionSlotText(sec: { slots: string[]; meetings?: unknown[] }) {
  return sec.slots.length || !sec.meetings?.length ? slotLabel(sec.slots) : "Custom times";
}

/** Slot families used for filtering: "1".."12", "L", "X". */
export function slotFamily(slot: string) {
  const m = slot.match(/^(\d+)/);
  if (m) return m[1];
  return slot[0];
}

export const fmtTime = (mins: number) => `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, "0")}`;
