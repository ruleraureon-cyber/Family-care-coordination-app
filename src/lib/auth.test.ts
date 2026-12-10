import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
const { safeNext } = await import("./auth");

describe("safeNext (open-redirect protection)", () => {
  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", 42, undefined])("rejects %s", (v) => {
    expect(safeNext(v)).toBe("/circles");
  });
  it("allows relative paths", () => expect(safeNext("/invite/abc")).toBe("/invite/abc"));
});
