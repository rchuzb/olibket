import { describe, expect, it } from "vitest";
import { addStreetEligibility, todayRouteBucket, todaySummary } from "@/lib/timeliness";

const now = Date.parse("2026-11-28T10:00:00Z"); // 15:00 Tashkent
const r = (status: string, start: string, end: string) => ({ status, planned_start_at: start, planned_end_at: end });

describe("todayRouteBucket", () => {
  it("includes a scheduled route later today as queued", () => {
    expect(todayRouteBucket(r("scheduled", "2026-11-28T15:00:00Z", "2026-11-28T17:00:00Z"), now)).toBe("queued");
  });
  it("includes an overdue unfinished route from yesterday as late", () => {
    expect(todayRouteBucket(r("scheduled", "2026-11-27T15:00:00Z", "2026-11-27T17:00:00Z"), now)).toBe("late");
  });
  it("includes an in-progress route", () => {
    expect(todayRouteBucket(r("in_progress", "2026-11-28T09:00:00Z", "2026-11-28T12:00:00Z"), now)).toBe("in_progress");
  });
  it("excludes tomorrow's scheduled routes and earlier completed ones; today's completed are 'completed'", () => {
    expect(todayRouteBucket(r("scheduled", "2026-11-29T15:00:00Z", "2026-11-29T17:00:00Z"), now)).toBeNull();
    expect(todayRouteBucket(r("completed", "2026-11-28T05:00:00Z", "2026-11-28T06:00:00Z"), now)).toBe("completed");
    expect(todayRouteBucket(r("completed", "2026-11-27T05:00:00Z", "2026-11-27T06:00:00Z"), now)).toBeNull();
    expect(todayRouteBucket(r("cancelled", "2026-11-28T05:00:00Z", "2026-11-28T06:00:00Z"), now)).toBeNull();
  });
});

describe("todaySummary", () => {
  it("counts completed / planned today and earlier late routes separately", () => {
    const s = todaySummary([
      r("completed", "2026-11-28T05:00:00Z", "2026-11-28T06:00:00Z"),
      r("scheduled", "2026-11-28T15:00:00Z", "2026-11-28T17:00:00Z"),
      r("cancelled", "2026-11-28T15:00:00Z", "2026-11-28T17:00:00Z"),
      r("scheduled", "2026-11-27T15:00:00Z", "2026-11-27T17:00:00Z"),
    ], now);
    expect(s).toEqual({ done: 1, total: 2, carried: 1 });
  });
});

describe("addStreetEligibility", () => {
  const base = { ...r("scheduled", "2026-11-28T15:00:00Z", "2026-11-28T17:00:00Z"), streetIds: ["a"] };
  it("allows a new street on a future scheduled route", () => expect(addStreetEligibility(base, "c", now).ok).toBe(true));
  it("refuses a duplicate street", () => expect(addStreetEligibility(base, "a", now).ok).toBe(false));
  it("refuses started, completed and expired routes", () => {
    expect(addStreetEligibility({ ...base, status: "in_progress" }, "c", now).ok).toBe(false);
    expect(addStreetEligibility({ ...base, status: "completed" }, "c", now).ok).toBe(false);
    expect(addStreetEligibility({ ...base, planned_end_at: "2026-11-28T09:00:00Z" }, "c", now).ok).toBe(false);
  });
});
