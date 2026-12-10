import { describe, it, expect } from "vitest";
import { taskSchema, appointmentSchema, infoSchema, inviteSchema, permissionSchema, createCircleSchema } from "./validation";

const baseTask = { title: "Shopping", category: "shopping", description: "", location: "", dueAt: "", assigneeId: "", recurrence: "none", visibility: "circle" };

describe("taskSchema", () => {
  it("accepts a minimal task and normalises empty strings", () => {
    const r = taskSchema.parse(baseTask);
    expect(r).toMatchObject({ description: null, assigneeId: null, dueAt: null });
  });
  it("rejects a door code in the description", () => {
    const r = taskSchema.safeParse({ ...baseTask, description: "Door code is 1234" });
    expect(r.success).toBe(false);
  });
  it("requires a date for repeating tasks", () => {
    expect(taskSchema.safeParse({ ...baseTask, recurrence: "weekly" }).success).toBe(false);
  });
  it("rejects non-uuid assignee (tampered form)", () => {
    expect(taskSchema.safeParse({ ...baseTask, assigneeId: "1 or 1=1" }).success).toBe(false);
  });
});

describe("appointmentSchema", () => {
  it("requires end after start", () => {
    const r = appointmentSchema.safeParse({ title: "GP", startsAt: "2026-12-12T10:00", endsAt: "2026-12-12T09:00", location: "", officialContactPhone: "", transportNeeded: "", transportNotes: "", companionId: "", organisationalNotes: "", visibility: "circle" });
    expect(r.success).toBe(false);
  });
  it("has no field for diagnosis or clinical detail", () => {
    const r = appointmentSchema.parse({ title: "GP", startsAt: "2026-12-12T10:00", endsAt: "", location: "", officialContactPhone: "", transportNeeded: "", transportNotes: "", companionId: "", organisationalNotes: "", visibility: "circle", diagnosis: "x" });
    expect(r).not.toHaveProperty("diagnosis");
  });
});

describe("other schemas", () => {
  it("blocks alarm codes in important information", () => {
    expect(infoSchema.safeParse({ kind: "access_note", label: "Alarm", body: "alarm code 9999", visibility: "coordinators" }).success).toBe(false);
  });
  it("limits invitation validity to 14 days", () => {
    expect(inviteSchema.safeParse({ email: "a@b.co", role: "member", validDays: "30" }).success).toBe(false);
    expect(inviteSchema.parse({ email: "A@B.co", role: "member", validDays: "7" }).email).toBe("a@b.co");
  });
  it("does not allow sharing to the recipient role (they always see everything)", () => {
    expect(permissionSchema.safeParse({ purpose: "x x x", categories: ["tasks"], roles: ["recipient"], basis: "recipient_in_app", reviewBy: "2027-01-01", attested: "on" }).success).toBe(false);
  });
  it("requires scope acknowledgement and is not pre-ticked", () => {
    expect(createCircleSchema.safeParse({ name: "Mum", recipientName: "Mum", setupFor: "someone_else" }).success).toBe(false);
  });
});

describe("checkboxes", () => {
  it("treats a missing (unticked) checkbox as false rather than an error", () => {
    const r = permissionSchema.parse({ purpose: "Shopping rota", categories: ["tasks"], roles: ["member"], basis: "recipient_agreed_in_person", reviewBy: "2027-01-01" });
    expect(r.attested).toBe(false);
  });
});
