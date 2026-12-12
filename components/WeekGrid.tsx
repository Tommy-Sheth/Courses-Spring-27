"use client";
import { DAYS, DAY_END, DAY_START, GRID_SLOTS, LAB_SLOTS, fmtTime, overlaps, type PlacedSession, type SlotDef } from "@/lib/slots";

export type Block = PlacedSession & { id: string; title: string; sub?: string; color: string; clash?: boolean };

const HOURS = Array.from({ length: (DAY_END - DAY_START) / 60 + 1 }, (_, i) => DAY_START + i * 60);
const pct = (m: number) => ((m - DAY_START) / (DAY_END - DAY_START)) * 100;

/**
 * The institute week on a real time axis (8:00–18:00). Background cells are the
 * official slots; lab slots (L1–L6, LX) overlap lectures, so they sit in a narrow
 * lane at the right of each day. Free cells can be clicked to look for courses in that slot.
 */
export function WeekGrid({ blocks, onSlot, compact = false }: { blocks: Block[]; onSlot?: (slot: string) => void; compact?: boolean }) {
  const cell = (s: SlotDef, x: SlotDef["sessions"][number], dayBlocks: Block[], cls: string) => {
    const taken = dayBlocks.some((b) => overlaps(b, x));
    const style = { top: `${pct(x.start)}%`, height: `${pct(x.end) - pct(x.start)}%` };
    const label = compact ? null : <span>{s.code}</span>;
    const time = `${fmtTime(x.start)}–${fmtTime(x.end)}`;
    return taken || !onSlot ? (
      <span key={s.code} className={`week__slot ${cls}`} style={style} title={`Slot ${s.code}, ${time}`}>
        {label}
      </span>
    ) : (
      <button key={s.code} type="button" className={`week__slot week__slot--free ${cls}`} style={style} onClick={() => onSlot(s.code)} title={`Find courses in slot ${s.code} (${time})`}>
        {label}
      </button>
    );
  };

  return (
    <div className={`week ${compact ? "week--compact" : "week--labs"}`}>
      <div className="week__head">
        <span />
        {DAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="week__body">
        <div className="week__axis" aria-hidden>
          {HOURS.map((h) => (
            <span key={h} style={{ top: `${pct(h)}%` }}>
              {fmtTime(h)}
            </span>
          ))}
        </div>
        {DAYS.map((d, di) => {
          const dayBlocks = blocks.filter((b) => b.day === di);
          return (
            <div key={d} className="week__day" aria-label={d}>
              {HOURS.slice(1, -1).map((h) => (
                <span key={h} className="week__rule" style={{ top: `${pct(h)}%` }} />
              ))}
              {GRID_SLOTS.flatMap((s) => s.sessions.filter((x) => x.day === di).map((x) => cell(s, x, dayBlocks, "")))}
              {!compact && LAB_SLOTS.flatMap((s) => s.sessions.filter((x) => x.day === di).map((x) => cell(s, x, dayBlocks, "week__lab")))}
              {dayBlocks.map((b, i) => (
                <div
                  key={b.id + i}
                  className={`week__block ${b.clash ? "week__block--clash" : ""}`}
                  style={{ top: `${pct(b.start)}%`, height: `${pct(b.end) - pct(b.start)}%`, ["--c" as string]: b.color }}
                  title={`${b.title} ${b.slot}, ${fmtTime(b.start)}–${fmtTime(b.end)}${b.venue ? ", " + b.venue : ""}${b.clash ? " (clash)" : ""}`}
                >
                  <strong>{b.title}</strong>
                  {!compact && <span>{b.sub ?? b.slot}</span>}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
