import { describe, expect, it } from "vitest";
import { friendlyWindow } from "@/lib/format";

describe("friendlyWindow", () => {
  const now = new Date("2026-11-28T10:00:00Z"); // 15:00 Tashkent
  it("labels today in Tashkent time", () => {
    expect(friendlyWindow("2026-11-28T15:00:00Z", "2026-11-28T17:00:00Z", now)).toBe("Bugun, 20:00–22:00");
  });
  it("labels tomorrow when the Tashkent date is the next day", () => {
    expect(friendlyWindow("2026-11-28T20:00:00Z", "2026-11-28T22:00:00Z", now)).toMatch(/^Ertaga, 01:00–03:00$/);
  });
});

import { compareHouse } from "@/lib/format";
describe("compareHouse", () => {
  it("sorts house numbers numerically within a street", () => {
    const rows = [["A", "10"], ["A", "2"], ["B", "1"], ["A", "1"]];
    rows.sort((a, b) => compareHouse(a[0]!, a[1]!, b[0]!, b[1]!));
    expect(rows.map((r) => r.join(""))).toEqual(["A1", "A2", "A10", "B1"]);
  });
});
