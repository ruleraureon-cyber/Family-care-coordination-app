import { describe, it, expect } from "vitest";
import { weekDays, findConflicts, isCovered, groupByDay, shiftWeek, type RotaItem } from "./rota";

describe("weekDays", () => {
  it("starts on Monday", () => {
    expect(weekDays("2026-12-10")).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
    expect(weekDays("2026-12-13")[0]).toBe("2026-12-07");
    expect(shiftWeek("2026-12-10", 1)).toBe("2026-12-17");
  });
});

describe("coverage", () => {
  it("never treats pending or unassigned as covered", () => {
    expect(isCovered({ status: "pending" })).toBe(false);
    expect(isCovered({ status: "unassigned" })).toBe(false);
    expect(isCovered({ status: "declined" })).toBe(false);
    expect(isCovered({ status: "accepted" })).toBe(true);
  });
});

describe("findConflicts", () => {
  const item = (id: string, at: string, personId = "p1", status: RotaItem["status"] = "accepted"): RotaItem => ({ id, kind: "task", title: id, at, personId, status });
  it("flags assignment on an unavailable day", () => {
    const c = findConflicts([item("a", "2026-12-10T10:00:00Z")], [{ user_id: "p1", day: "2026-12-10", is_available: false }]);
    expect(c).toEqual([{ itemId: "a", reason: expect.stringContaining("not available") }]);
  });
  it("flags close overlaps for the same person only", () => {
    const c = findConflicts([item("a", "2026-12-10T10:00:00Z"), item("b", "2026-12-10T11:00:00Z"), item("c", "2026-12-10T11:00:00Z", "p2")], []);
    expect(c.map((x) => x.itemId)).toEqual(["b"]);
  });
  it("ignores declined items", () => {
    expect(findConflicts([item("a", "2026-12-10T10:00:00Z", "p1", "declined")], [{ user_id: "p1", day: "2026-12-10", is_available: false }])).toEqual([]);
  });
  it("groups by London day", () => {
    const g = groupByDay([item("a", "2026-12-10T10:00:00Z")], weekDays("2026-12-10"));
    expect(g["2026-12-10"]).toHaveLength(1);
  });
});
