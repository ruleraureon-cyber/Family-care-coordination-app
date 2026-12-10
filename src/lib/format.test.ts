import { describe, it, expect } from "vitest";
import { localInputToIso, isoToLocalInput, londonDay } from "./format";

describe("UK time conversion", () => {
  it("handles GMT (winter)", () => {
    expect(localInputToIso("2026-12-10T09:30")).toBe("2026-12-10T09:30:00.000Z");
  });
  it("handles BST (summer)", () => {
    expect(localInputToIso("2026-07-01T09:30")).toBe("2026-07-01T08:30:00.000Z");
    expect(isoToLocalInput("2026-07-01T08:30:00.000Z")).toBe("2026-07-01T09:30");
  });
  it("rejects malformed input", () => {
    expect(localInputToIso("tomorrow")).toBeNull();
  });
  it("uses the London calendar day", () => {
    expect(londonDay("2026-07-01T23:30:00.000Z")).toBe("2026-07-02");
  });
});
