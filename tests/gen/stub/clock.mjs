// Pins "now" for every logic suite (injected by run.sh), so code that reads today's date
// (localToday in src/lib/day.ts, isOverdue, loot lines, session timestamps) gives the same answer every day.
// Same default as the e2e clock; GEN_NOW (or E2E_NOW) overrides. Time still moves forward from the pin.
const RealDate = globalThis.Date;
const PIN = RealDate.parse(process.env.GEN_NOW || process.env.E2E_NOW || "2026-10-15T15:00:00-05:00");
if (Number.isNaN(PIN)) throw new Error("GEN_NOW is not a date");
const offset = PIN - RealDate.now();
class PinnedDate extends RealDate {
  constructor(...a) { if (a.length === 0) super(RealDate.now() + offset); else super(...a); }
  static now() { return RealDate.now() + offset; }
}
globalThis.Date = PinnedDate;
export const GEN_NOW = PIN;
