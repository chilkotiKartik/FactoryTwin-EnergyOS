import { describe, expect, it } from "vitest";
import { localMinuteOfDay, localParts } from "@/domain/time";

/** The slow way, straight from the calendar. */
const byCalendar = (ts: number, tz: string) => {
  const p = localParts(ts, tz);
  return p.hour * 60 + p.minute;
};

describe("localMinuteOfDay", () => {
  // Kolkata and Kathmandu sit off the hour; London and Lord Howe move their clocks, Lord Howe by half an hour.
  it.each(["Asia/Kolkata", "Asia/Kathmandu", "UTC", "Europe/London", "America/New_York", "Australia/Lord_Howe"])("agrees with the calendar in %s, through a year of clock changes", (tz) => {
    const from = Date.UTC(2026, 0, 1);
    for (let ts = from; ts < from + 366 * 86400000; ts += 7 * 60000 + 13) if (localMinuteOfDay(ts, tz) !== byCalendar(ts, tz)) expect.fail(`${new Date(ts).toISOString()} ${tz}`);
  }, 30000);

  it("agrees every minute around a clock change, in any order", () => {
    const change = Date.UTC(2026, 2, 29, 1);
    const minutes = Array.from({ length: 240 }, (_, i) => change + (i - 120) * 60000);
    for (const ts of [...minutes, ...minutes.toReversed()]) expect(localMinuteOfDay(ts, "Europe/London")).toBe(byCalendar(ts, "Europe/London"));
  });

  it("works before 1970", () => expect(localMinuteOfDay(-90 * 60000, "UTC")).toBe(22 * 60 + 30));
});
