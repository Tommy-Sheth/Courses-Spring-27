/** Calendar (.ics) and timetable image exports for the planner. Everything is built in the browser. */
import { DAYS, DAY_END, DAY_START, GRID_SLOTS, LAB_SLOTS, fmtTime, type PlacedSession } from "./slots";

export type ExportItem = { code: string; name: string; color: string; sessions: PlacedSession[]; instructors: string[]; slot: string; /** the student's own remark */ note?: string; /** edited or added by hand */ manual?: boolean };

/* ---------- .ics */

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** RFC 5545 line folding: at most 75 octets per line, continuation lines start with a space. */
function fold(line: string) {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
const hms = (mins: number) => `${pad(Math.floor(mins / 60))}${pad(mins % 60)}00`;

/** Weekly events from `first` to `last` (YYYY-MM-DD, inclusive), in India time. */
export function buildIcs(items: ExportItem[], first: string, last: string, calName: string) {
  const start = new Date(`${first}T00:00:00Z`);
  const end = new Date(`${last}T00:00:00Z`);
  if (isNaN(+start) || isNaN(+end) || end < start) throw new Error("Pick a last day after the first day.");
  // 23:59:59 IST on the last day, written in UTC as RFC 5545 requires with TZID starts
  const until = `${ymd(end)}T182959Z`;
  const now = new Date();
  const stamp = `${ymd(now)}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Course Finder//Timetable//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(calName)}`,
    "X-WR-TIMEZONE:Asia/Kolkata",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Kolkata",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0530",
    "TZOFFSETTO:+0530",
    "TZNAME:IST",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];
  for (const it of items) {
    it.sessions.forEach((s, k) => {
      // DAYS[0] is Monday; getUTCDay() has Sunday as 0
      const offset = (s.day + 1 - start.getUTCDay() + 7) % 7;
      const day = new Date(start.getTime() + offset * 86400000);
      if (day > end) return;
      const desc = [`Slot ${s.slot}`, it.instructors.length ? `Professors: ${it.instructors.join(", ")}` : "", it.manual ? "Edited or added by hand, not from ASC" : "", it.note ? `Note: ${it.note}` : ""].filter(Boolean).join("\n");
      lines.push(
        "BEGIN:VEVENT",
        `UID:${it.code.replace(/\s+/g, "")}-${s.slot}-${DAYS[s.day]}-${k}-${first}@course-finder`,
        `DTSTAMP:${stamp}`,
        `DTSTART;TZID=Asia/Kolkata:${ymd(day)}T${hms(s.start)}`,
        `DTEND;TZID=Asia/Kolkata:${ymd(day)}T${hms(s.end)}`,
        `RRULE:FREQ=WEEKLY;UNTIL=${until}`,
        `SUMMARY:${esc(`${it.code} ${it.name}`)}`,
        ...(s.venue ? [`LOCATION:${esc(s.venue)}`] : []),
        `DESCRIPTION:${esc(desc)}`,
        "END:VEVENT",
      );
    });
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/* ---------- timetable image */

export async function timetablePng(items: ExportItem[], title: string): Promise<Blob> {
  const W = 1400;
  const H = 900;
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = W * scale;
  canvas.height = H * scale;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("This browser can't draw images.");
  try {
    await document.fonts?.ready;
  } catch {
    /* fall back to the system font */
  }
  const font = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  g.scale(scale, scale);
  const C = { paper: "#ffffff", panel: "#f0f3ee", ink: "#17212b", muted: "#5b6670", rule: "#dce2da" };
  g.fillStyle = C.paper;
  g.fillRect(0, 0, W, H);

  const left = 64;
  const top = 120;
  const right = 24;
  const bottom = 36;
  const colW = (W - left - right) / DAYS.length;
  const y = (m: number) => top + ((m - DAY_START) / (DAY_END - DAY_START)) * (H - top - bottom);

  g.fillStyle = C.ink;
  g.font = `700 28px ${font}`;
  g.textBaseline = "alphabetic";
  g.fillText(title, left, 46);
  g.fillStyle = C.muted;
  g.font = `400 15px ${font}`;
  g.fillText(items.map((i) => i.code).join("  ·  "), left, 72);

  // day headers and hour lines
  g.font = `700 15px ${font}`;
  DAYS.forEach((d, i) => {
    g.fillStyle = C.ink;
    g.fillText(d, left + i * colW + 8, top - 10);
  });
  g.font = `400 12px ${font}`;
  for (let h = DAY_START; h <= DAY_END; h += 60) {
    g.strokeStyle = C.rule;
    g.lineWidth = 1;
    g.setLineDash(h === DAY_START || h === DAY_END ? [] : [4, 4]);
    g.beginPath();
    g.moveTo(left, y(h) + 0.5);
    g.lineTo(W - right, y(h) + 0.5);
    g.stroke();
    g.fillStyle = C.muted;
    g.fillText(fmtTime(h), 14, y(h) + 4);
  }
  g.setLineDash([]);
  for (let i = 0; i <= DAYS.length; i++) {
    g.beginPath();
    g.moveTo(left + i * colW + 0.5, top);
    g.lineTo(left + i * colW + 0.5, H - bottom);
    g.stroke();
  }

  const round = (x: number, yy: number, w: number, h: number, r = 4) => {
    g.beginPath();
    g.roundRect ? g.roundRect(x, yy, w, h, r) : g.rect(x, yy, w, h);
  };
  const lane = 26;

  // background slot cells
  g.font = `600 12px ${font}`;
  for (const s of GRID_SLOTS)
    for (const x of s.sessions) {
      const bx = left + x.day * colW + 4;
      round(bx, y(x.start) + 2, colW - 12 - lane, y(x.end) - y(x.start) - 4);
      g.fillStyle = C.panel;
      g.fill();
      g.fillStyle = C.muted;
      g.fillText(s.code, bx + 6, y(x.start) + 16);
    }
  for (const s of LAB_SLOTS)
    for (const x of s.sessions) {
      const bx = left + (x.day + 1) * colW - lane - 4;
      round(bx, y(x.start) + 2, lane, y(x.end) - y(x.start) - 4);
      g.fillStyle = C.panel;
      g.fill();
      g.save();
      g.fillStyle = C.muted;
      g.translate(bx + lane / 2 + 4, y(x.start) + 10);
      g.rotate(Math.PI / 2);
      g.fillText(s.code, 0, 0);
      g.restore();
    }

  // the plan
  const clip = (text: string, w: number) => {
    if (g.measureText(text).width <= w) return text;
    let t = text;
    while (t.length > 1 && g.measureText(t + "…").width > w) t = t.slice(0, -1);
    return t + "…";
  };
  for (const it of items)
    for (const s of it.sessions) {
      const bx = left + s.day * colW + 4;
      const by = y(s.start) + 2;
      const bw = colW - 8;
      const bh = y(s.end) - y(s.start) - 4;
      round(bx, by, bw, bh);
      g.fillStyle = C.paper;
      g.fill();
      g.fillStyle = it.color + "2b";
      g.fill();
      g.fillStyle = it.color;
      g.fillRect(bx, by, 4, bh);
      g.fillStyle = C.ink;
      g.font = `700 15px ${font}`;
      g.fillText(clip(it.code, bw - 16), bx + 10, by + 19);
      g.font = `400 12px ${font}`;
      g.fillStyle = C.muted;
      if (bh > 36) g.fillText(clip(`${s.slot}${s.venue ? ", " + s.venue : ""}`, bw - 16), bx + 10, by + 35);
      if (bh > 52) g.fillText(clip(it.name, bw - 16), bx + 10, by + 50);
    }

  return new Promise((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error("Couldn't make the image."))), "image/png"));
}

export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
