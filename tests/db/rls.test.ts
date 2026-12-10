/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Row Level Security and permission tests. These run against a real local Supabase
 * (Postgres + GoTrue + PostgREST) using ordinary signed-in user sessions, exactly as the
 * browser and server would. The service-role client is used only to arrange fixtures.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { admin, makeUser, makeAnon, ok, inDays, circleWithMembers, invite, join, type TestUser } from "./helpers";

const ALL_TABLES = [
  "care_circles", "circle_members", "invitations", "recipient_permissions", "tasks", "task_events",
  "appointments", "updates", "update_comments", "contacts", "important_info", "availability",
  "audit_events",
] as const;

async function seedContent(by: TestUser, circleId: string) {
  const task = ok(await by.client.from("tasks").insert({ circle_id: circleId, title: "Collect groceries", created_by: by.id }).select().single());
  const privateTask = ok(await by.client.from("tasks").insert({ circle_id: circleId, title: "Coordinators only", created_by: by.id, visibility: "coordinators" }).select().single());
  const appt = ok(await by.client.from("appointments").insert({ circle_id: circleId, title: "Optician", starts_at: new Date(Date.now() + 864e5).toISOString(), created_by: by.id }).select().single());
  const update = ok(await by.client.from("updates").insert({ circle_id: circleId, author_id: by.id, body: "Shopping done today" }).select().single());
  const privateUpdate = ok(await by.client.from("updates").insert({ circle_id: circleId, author_id: by.id, body: "For coordinators", visibility: "coordinators" }).select().single());
  const contact = ok(await by.client.from("contacts").insert({ circle_id: circleId, name: "Neighbour", phone: "01234 000000", created_by: by.id }).select().single());
  const info = ok(await by.client.from("important_info").insert({ circle_id: circleId, kind: "document_reference", label: "Tenancy agreement", body: "Blue folder", created_by: by.id }).select().single());
  return { task, privateTask, appt, update, privateUpdate, contact, info };
}

describe("cross-circle isolation and IDOR", () => {
  let a: Awaited<ReturnType<typeof circleWithMembers>>;
  let b: Awaited<ReturnType<typeof circleWithMembers>>;
  let bContent: Awaited<ReturnType<typeof seedContent>>;

  beforeAll(async () => {
    a = await circleWithMembers();
    b = await circleWithMembers();
    await seedContent(a.owner, a.circleId);
    bContent = await seedContent(b.owner, b.circleId);
  });

  it("an owner of circle A sees nothing from circle B in any table", async () => {
    for (const table of ALL_TABLES) {
      const column = table === "care_circles" ? "id" : "circle_id";
      const cols = table === "invitations" ? "id, email, role" : "*";
      const { data, error } = await a.owner.client.from(table).select(cols).eq(column, b.circleId);
      expect(error, table).toBeNull();
      expect(data, table).toEqual([]);
    }
  });

  it("cannot insert into another circle", async () => {
    const r1 = await a.owner.client.from("tasks").insert({ circle_id: b.circleId, title: "x", created_by: a.owner.id });
    expect(r1.error).not.toBeNull();
    const r2 = await a.owner.client.from("updates").insert({ circle_id: b.circleId, author_id: a.owner.id, body: "x" });
    expect(r2.error).not.toBeNull();
    const r3 = await a.owner.client.from("contacts").insert({ circle_id: b.circleId, name: "x", created_by: a.owner.id });
    expect(r3.error).not.toBeNull();
  });

  it("cannot update or delete another circle's rows by id (IDOR)", async () => {
    const u = await a.owner.client.from("tasks").update({ title: "hijacked" }).eq("id", bContent.task.id).select();
    expect(u.data ?? []).toEqual([]);
    const d = await a.owner.client.from("contacts").delete().eq("id", bContent.contact.id).select();
    expect(d.data ?? []).toEqual([]);
    const still = ok(await admin.from("tasks").select("title").eq("id", bContent.task.id).single());
    expect(still.title).toBe("Collect groceries");
  });

  it("cannot move a task into another circle", async () => {
    const own = ok(await a.owner.client.from("tasks").select("id").eq("circle_id", a.circleId).limit(1).single());
    const r = await a.owner.client.from("tasks").update({ circle_id: b.circleId }).eq("id", own.id);
    expect(r.error).not.toBeNull();
  });

  it("workflow functions refuse other circles' ids", async () => {
    for (const [fn, args] of [
      ["volunteer_for_task", { p_task: bContent.task.id }],
      ["complete_task", { p_task: bContent.task.id }],
      ["respond_to_task", { p_task: bContent.task.id, p_accept: true }],
      ["volunteer_for_appointment", { p_appt: bContent.appt.id }],
      ["edit_update", { p_update: bContent.update.id, p_body: "x" }],
      ["delete_update", { p_update: bContent.update.id }],
      ["export_circle", { p_circle: b.circleId }],
      ["delete_circle", { p_circle: b.circleId, p_confirm_name: "Test circle" }],
      ["leave_circle", { p_circle: b.circleId }],
      ["create_invitation", { p_circle: b.circleId, p_email: "x@example.test", p_role: "member", p_valid_days: 7 }],
    ] as const) {
      const r = await a.owner.client.rpc(fn, args as never);
      expect(r.error, fn).not.toBeNull();
    }
    const circle = ok(await admin.from("care_circles").select("id").eq("id", b.circleId));
    expect(circle).toHaveLength(1);
  });

  it("anonymous visitors read nothing and cannot call workflow functions", async () => {
    const anon = await makeAnon();
    for (const table of [...ALL_TABLES, "profiles", "notifications", "support_cases"]) {
      const { data } = await anon.from(table).select("*").limit(1);
      expect(data ?? [], table).toEqual([]);
    }
    const r = await anon.rpc("create_circle", { p_name: "x", p_recipient_name: "x", p_setup_for: "self", p_scope_acknowledged: true });
    expect(r.error).not.toBeNull();
  });

  it("profiles of strangers are invisible", async () => {
    const r = ok(await a.owner.client.from("profiles").select("id").eq("id", b.owner.id));
    expect(r).toEqual([]);
  });
});

describe("recipient-led permissions", () => {
  it("nobody but the recipient sees data until a permission is recorded, and loses it on revocation", async () => {
    const { owner, circleId } = await circleWithMembers({ grant: false });
    const denied = await owner.client.from("tasks").insert({ circle_id: circleId, title: "x", created_by: owner.id });
    expect(denied.error).not.toBeNull();

    const permId = ok(await owner.client.rpc("record_permission", {
      p_circle: circleId, p_purpose: "Shopping rota", p_categories: ["tasks"], p_roles: ["coordinator", "member"],
      p_basis: "recipient_agreed_in_person", p_review_by: inDays(30), p_attested: true,
    })) as string;
    ok(await owner.client.from("tasks").insert({ circle_id: circleId, title: "Shopping", created_by: owner.id }));
    // Categories not covered remain closed.
    const contact = await owner.client.from("contacts").insert({ circle_id: circleId, name: "x", created_by: owner.id });
    expect(contact.error).not.toBeNull();

    ok(await owner.client.rpc("revoke_permission", { p_permission: permId }));
    const after = ok(await owner.client.from("tasks").select("id").eq("circle_id", circleId));
    expect(after).toEqual([]);
  });

  it("owner must attest and choose a basis when recording agreement for someone else", async () => {
    const { owner, circleId } = await circleWithMembers({ grant: false });
    const noAttest = await owner.client.rpc("record_permission", {
      p_circle: circleId, p_purpose: "x x x", p_categories: ["tasks"], p_roles: ["member"],
      p_basis: "recipient_agreed_in_person", p_review_by: inDays(30), p_attested: false,
    });
    expect(noAttest.error).not.toBeNull();
    const badBasis = await owner.client.rpc("record_permission", {
      p_circle: circleId, p_purpose: "x x x", p_categories: ["tasks"], p_roles: ["member"],
      p_basis: "recipient_in_app", p_review_by: inDays(30), p_attested: true,
    });
    expect(badBasis.error).not.toBeNull();
    const farReview = await owner.client.rpc("record_permission", {
      p_circle: circleId, p_purpose: "x x x", p_categories: ["tasks"], p_roles: ["member"],
      p_basis: "recipient_agreed_in_person", p_review_by: inDays(800), p_attested: true,
    });
    expect(farReview.error).not.toBeNull();
  });

  it("once the recipient joins, only they can grant; they can remove the owner and take ownership", async () => {
    const { owner, circleId } = await circleWithMembers();
    const recipient = await makeUser("Recipient");
    await join(owner, circleId, recipient, "recipient");

    const ownerGrant = await owner.client.rpc("record_permission", {
      p_circle: circleId, p_purpose: "More sharing", p_categories: ["contacts"], p_roles: ["readonly"],
      p_basis: "recipient_agreed_in_person", p_review_by: inDays(30), p_attested: true,
    });
    expect(ownerGrant.error?.message).toMatch(/only they can grant/);

    ok(await recipient.client.rpc("record_permission", {
      p_circle: circleId, p_purpose: "Neighbour can see contacts", p_categories: ["contacts"], p_roles: ["readonly"],
      p_basis: "recipient_in_app", p_review_by: inDays(30), p_attested: true,
    }));

    // Recipient sees everything regardless of permissions.
    ok(await owner.client.from("tasks").insert({ circle_id: circleId, title: "Bins", created_by: owner.id }));
    const seen = ok(await recipient.client.from("tasks").select("id").eq("circle_id", circleId));
    expect(seen.length).toBe(1);

    // Owner cannot remove the recipient.
    const recipientMember = ok(await owner.client.from("circle_members").select("id").eq("circle_id", circleId).eq("user_id", recipient.id).single());
    const r = await owner.client.rpc("remove_member", { p_member: recipientMember.id });
    expect(r.error).not.toBeNull();

    // Recipient removes the owner: ownership passes to the recipient.
    const ownerMember = ok(await recipient.client.from("circle_members").select("id").eq("circle_id", circleId).eq("user_id", owner.id).single());
    ok(await recipient.client.rpc("remove_member", { p_member: ownerMember.id }));
    const circle = ok(await admin.from("care_circles").select("owner_id").eq("id", circleId).single());
    expect(circle.owner_id).toBe(recipient.id);
    const ownerView = ok(await owner.client.from("tasks").select("id").eq("circle_id", circleId));
    expect(ownerView).toEqual([]);
  });

  it("members can read permission records but not change them", async () => {
    const { owner, circleId } = await circleWithMembers();
    const member = await makeUser("Member");
    await join(owner, circleId, member, "member");
    const perms = ok(await member.client.from("recipient_permissions").select("id").eq("circle_id", circleId));
    expect(perms.length).toBe(1);
    const revoke = await member.client.rpc("revoke_permission", { p_permission: perms[0].id });
    expect(revoke.error).not.toBeNull();
    const direct = await member.client.from("recipient_permissions").update({ revoked_at: new Date().toISOString() }).eq("id", perms[0].id);
    expect(direct.error).not.toBeNull();
  });
});

describe("roles", () => {
  let owner: TestUser, coordinator: TestUser, member: TestUser, readonly: TestUser;
  let circleId: string;
  let content: Awaited<ReturnType<typeof seedContent>>;

  beforeAll(async () => {
    ({ owner, circleId } = await circleWithMembers());
    coordinator = await makeUser("Coord");
    member = await makeUser("Member");
    readonly = await makeUser("Readonly");
    await join(owner, circleId, coordinator, "coordinator");
    await join(owner, circleId, member, "member");
    await join(owner, circleId, readonly, "readonly");
    content = await seedContent(owner, circleId);
  });

  it("members cannot create, edit or delete tasks directly", async () => {
    const ins = await member.client.from("tasks").insert({ circle_id: circleId, title: "x", created_by: member.id });
    expect(ins.error).not.toBeNull();
    const upd = await member.client.from("tasks").update({ title: "x" }).eq("id", content.task.id).select();
    expect(upd.data ?? []).toEqual([]);
    const del = await member.client.from("tasks").delete().eq("id", content.task.id).select();
    expect(del.data ?? []).toEqual([]);
  });

  it("coordinators-only rows are hidden from members", async () => {
    const tasks = ok(await member.client.from("tasks").select("id").eq("circle_id", circleId));
    expect(tasks.map((t: any) => t.id)).toContain(content.task.id);
    expect(tasks.map((t: any) => t.id)).not.toContain(content.privateTask.id);
    const updates = ok(await member.client.from("updates").select("id").eq("circle_id", circleId));
    expect(updates.map((u: any) => u.id)).not.toContain(content.privateUpdate.id);
    const coordTasks = ok(await coordinator.client.from("tasks").select("id").eq("circle_id", circleId));
    expect(coordTasks.map((t: any) => t.id)).toContain(content.privateTask.id);
  });

  it("read-only helpers see nothing that was not shared with their role", async () => {
    for (const table of ["tasks", "appointments", "updates", "contacts", "important_info"] as const) {
      const data = ok(await readonly.client.from(table).select("id").eq("circle_id", circleId));
      expect(data, table).toEqual([]);
    }
    const post = await readonly.client.from("updates").insert({ circle_id: circleId, author_id: readonly.id, body: "hi" });
    expect(post.error).not.toBeNull();
  });

  it("members cannot see invitations, the access history or invite people", async () => {
    expect(ok(await member.client.from("invitations").select("id").eq("circle_id", circleId))).toEqual([]);
    const audit = ok(await member.client.from("audit_events").select("id, actor_id").eq("circle_id", circleId));
    expect(audit.every((r: any) => r.actor_id === member.id)).toBe(true);
    const inv = await member.client.rpc("create_invitation", { p_circle: circleId, p_email: "z@example.test", p_role: "member", p_valid_days: 7 });
    expect(inv.error).not.toBeNull();
  });

  it("no role escalation: members cannot change roles; coordinators cannot invite coordinators or remove coordinators", async () => {
    const myRow = ok(await member.client.from("circle_members").select("id").eq("circle_id", circleId).eq("user_id", member.id).single());
    expect((await member.client.rpc("change_member_role", { p_member: myRow.id, p_role: "coordinator" })).error).not.toBeNull();
    expect((await member.client.from("circle_members").update({ role: "coordinator" }).eq("id", myRow.id)).error).not.toBeNull();
    expect((await coordinator.client.rpc("change_member_role", { p_member: myRow.id, p_role: "coordinator" })).error).not.toBeNull();
    expect((await coordinator.client.rpc("create_invitation", { p_circle: circleId, p_email: "c@example.test", p_role: "coordinator", p_valid_days: 7 })).error).not.toBeNull();
    const ownerRow = ok(await coordinator.client.from("circle_members").select("id").eq("circle_id", circleId).eq("user_id", owner.id).single());
    expect((await coordinator.client.rpc("remove_member", { p_member: ownerRow.id })).error).not.toBeNull();
    expect((await member.client.from("circle_members").insert({ circle_id: circleId, user_id: member.id, role: "recipient" })).error).not.toBeNull();
    expect((await member.client.from("care_circles").update({ owner_id: member.id }).eq("id", circleId)).error).not.toBeNull();
  });

  it("tasks are covered only when the assignee accepts", async () => {
    const t = ok(await owner.client.from("tasks").insert({ circle_id: circleId, title: "Lift to shops", created_by: owner.id, assignee_id: member.id, assignment_status: "accepted" }).select().single());
    expect(t.assignment_status).toBe("pending");
    // Coordinator cannot mark it accepted on the member's behalf.
    const fake = await owner.client.from("tasks").update({ assignment_status: "accepted" }).eq("id", t.id);
    expect(fake.error).not.toBeNull();
    // Another member cannot respond.
    expect((await coordinator.client.rpc("respond_to_task", { p_task: t.id, p_accept: true })).error).not.toBeNull();
    ok(await member.client.rpc("respond_to_task", { p_task: t.id, p_accept: true }));
    const after = ok(await admin.from("tasks").select("assignment_status").eq("id", t.id).single());
    expect(after.assignment_status).toBe("accepted");
    const events = ok(await owner.client.from("task_events").select("event_type").eq("task_id", t.id));
    expect(events.map((e: any) => e.event_type)).toEqual(expect.arrayContaining(["created", "requested", "accepted"]));
  });

  it("assigning to a read-only helper or a non-member is refused", async () => {
    const r1 = await owner.client.from("tasks").insert({ circle_id: circleId, title: "x", created_by: owner.id, assignee_id: readonly.id });
    expect(r1.error).not.toBeNull();
    const stranger = await makeUser("Stranger");
    const r2 = await owner.client.from("tasks").insert({ circle_id: circleId, title: "x", created_by: owner.id, assignee_id: stranger.id });
    expect(r2.error).not.toBeNull();
  });

  it("recurring tasks create the next occurrence as an unaccepted request", async () => {
    const due = new Date(Date.now() + 2 * 864e5).toISOString();
    const t = ok(await owner.client.from("tasks").insert({ circle_id: circleId, title: "Weekly shop", created_by: owner.id, assignee_id: member.id, recurrence: "weekly", due_at: due }).select().single());
    ok(await member.client.rpc("respond_to_task", { p_task: t.id, p_accept: true }));
    const nextId = ok(await member.client.rpc("complete_task", { p_task: t.id, p_note: "All done" })) as string;
    const next = ok(await admin.from("tasks").select("*").eq("id", nextId).single());
    expect(next.assignment_status).toBe("pending");
    expect(next.assignee_id).toBe(member.id);
    expect(new Date(next.due_at).getTime() - new Date(due).getTime()).toBe(7 * 864e5);
    expect(next.series_id).toBe(t.series_id);
  });

  it("read-only helpers cannot volunteer; members can volunteer for unassigned tasks", async () => {
    const t = ok(await owner.client.from("tasks").insert({ circle_id: circleId, title: "Prescription collection", created_by: owner.id }).select().single());
    expect((await readonly.client.rpc("volunteer_for_task", { p_task: t.id })).error).not.toBeNull();
    ok(await member.client.rpc("volunteer_for_task", { p_task: t.id }));
    expect((await coordinator.client.rpc("volunteer_for_task", { p_task: t.id })).error).not.toBeNull();
  });

  it("only authors can edit or delete their updates; deletion erases content", async () => {
    expect((await member.client.rpc("edit_update", { p_update: content.update.id, p_body: "changed" })).error).not.toBeNull();
    const mine = ok(await member.client.from("updates").insert({ circle_id: circleId, author_id: member.id, body: "Visited today" }).select().single());
    ok(await member.client.rpc("edit_update", { p_update: mine.id, p_body: "Visited this morning" }));
    ok(await member.client.rpc("delete_update", { p_update: mine.id }));
    const row = ok(await admin.from("updates").select("body, deleted_at").eq("id", mine.id).single());
    expect(row.body).toBeNull();
    expect(row.deleted_at).not.toBeNull();
    const spoof = await member.client.from("updates").insert({ circle_id: circleId, author_id: owner.id, body: "impersonation" });
    expect(spoof.error).not.toBeNull();
  });

  it("only owner or recipient can export a circle", async () => {
    expect((await coordinator.client.rpc("export_circle", { p_circle: circleId })).error).not.toBeNull();
    expect((await member.client.rpc("export_circle", { p_circle: circleId })).error).not.toBeNull();
    const data = ok(await owner.client.rpc("export_circle", { p_circle: circleId })) as Record<string, unknown>;
    expect(data).toHaveProperty("tasks");
  });

  it("removed members lose access and their open tasks are released", async () => {
    const helper = await makeUser("Helper");
    await join(owner, circleId, helper, "member");
    const t = ok(await owner.client.from("tasks").insert({ circle_id: circleId, title: "Bins out", created_by: owner.id, assignee_id: helper.id }).select().single());
    ok(await helper.client.rpc("respond_to_task", { p_task: t.id, p_accept: true }));
    const row = ok(await owner.client.from("circle_members").select("id").eq("circle_id", circleId).eq("user_id", helper.id).eq("status", "active").single());
    ok(await owner.client.rpc("remove_member", { p_member: row.id }));
    expect(ok(await helper.client.from("tasks").select("id").eq("circle_id", circleId))).toEqual([]);
    expect(ok(await helper.client.from("care_circles").select("id").eq("id", circleId))).toEqual([]);
    const released = ok(await admin.from("tasks").select("assignee_id, assignment_status").eq("id", t.id).single());
    expect(released).toEqual({ assignee_id: null, assignment_status: "unassigned" });
  });
});

describe("invitations", () => {
  it("are single-use, email-bound, revocable and expire", async () => {
    const { owner, circleId } = await circleWithMembers();
    const invitee = await makeUser("Invitee");
    const wrong = await makeUser("Wrong");

    const inv = await invite(owner, circleId, invitee, "member");
    const preview = ok(await wrong.client.rpc("preview_invitation", { p_token: inv.token })) as { state: string; circle_name: string | null }[];
    expect(preview[0].state).toBe("wrong_account");
    expect(preview[0].circle_name).toBeNull();
    expect((await wrong.client.rpc("accept_invitation", { p_token: inv.token })).error).not.toBeNull();

    ok(await invitee.client.rpc("accept_invitation", { p_token: inv.token }));
    expect((await invitee.client.rpc("accept_invitation", { p_token: inv.token })).error).not.toBeNull();

    const second = await makeUser("Second");
    const inv2 = await invite(owner, circleId, second, "member");
    ok(await owner.client.rpc("revoke_invitation", { p_invitation: inv2.invitation_id }));
    expect((await second.client.rpc("accept_invitation", { p_token: inv2.token })).error).not.toBeNull();

    const third = await makeUser("Third");
    const inv3 = await invite(owner, circleId, third, "member");
    await admin.from("invitations").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("id", inv3.invitation_id);
    const p3 = ok(await third.client.rpc("preview_invitation", { p_token: inv3.token })) as { state: string }[];
    expect(p3[0].state).toBe("expired");
    expect((await third.client.rpc("accept_invitation", { p_token: inv3.token })).error).not.toBeNull();

    expect((await third.client.rpc("accept_invitation", { p_token: "0".repeat(64) })).error).not.toBeNull();
  });

  it("never exposes token hashes and rejects invalid validity periods", async () => {
    const { owner, circleId } = await circleWithMembers();
    const x = await makeUser("X");
    await invite(owner, circleId, x, "member");
    const r = await owner.client.from("invitations").select("token_hash").eq("circle_id", circleId);
    expect(r.error).not.toBeNull();
    const bad = await owner.client.rpc("create_invitation", { p_circle: circleId, p_email: "y@example.test", p_role: "member", p_valid_days: 30 });
    expect(bad.error).not.toBeNull();
  });
});

describe("notifications", () => {
  it("are discreet by default, never contain task content, and are private to each user", async () => {
    const { owner, circleId } = await circleWithMembers();
    const member = await makeUser("Member");
    const other = await makeUser("Other");
    await join(owner, circleId, member, "member");
    await join(owner, circleId, other, "member");
    ok(await owner.client.from("tasks").insert({ circle_id: circleId, title: "Secret-title-XYZ", description: "Sensitive", created_by: owner.id, assignee_id: member.id }));

    const notes = ok(await member.client.from("notifications").select("*"));
    expect(notes.length).toBeGreaterThan(0);
    for (const n of notes) {
      expect(n.message).not.toMatch(/Secret-title-XYZ|Sensitive|Test circle/);
      expect(n.message).toBe("You have something new to look at in CareCircle.");
    }
    // Non-discreet mode names the circle but still not the content.
    ok(await member.client.from("notification_prefs").update({ discreet: false }).eq("user_id", member.id));
    ok(await owner.client.from("tasks").insert({ circle_id: circleId, title: "Secret-title-ABC", created_by: owner.id, assignee_id: member.id }));
    const latest = ok(await member.client.from("notifications").select("message").order("created_at", { ascending: false }).limit(1).single());
    expect(latest.message).toMatch(/Test circle/);
    expect(latest.message).not.toMatch(/Secret-title-ABC/);

    expect(ok(await other.client.from("notifications").select("id").eq("user_id", member.id))).toEqual([]);
    const forge = await other.client.from("notifications").insert({ user_id: member.id, kind: "x", message: "phish", link: "/" });
    expect(forge.error).not.toBeNull();
    const notify = await other.client.rpc("notify", { p_user: member.id, p_circle: circleId, p_kind: "x", p_link: "/" });
    expect(notify.error).not.toBeNull();
  });

  it("posts visible only to coordinators do not notify members", async () => {
    const { owner, circleId } = await circleWithMembers();
    const member = await makeUser("Member");
    const coord = await makeUser("Coord");
    await join(owner, circleId, member, "member");
    await join(owner, circleId, coord, "coordinator");
    const before = ok(await member.client.from("notifications").select("id")).length;
    ok(await owner.client.from("updates").insert({ circle_id: circleId, author_id: owner.id, body: "private", visibility: "coordinators" }));
    expect(ok(await member.client.from("notifications").select("id")).length).toBe(before);
    expect(ok(await coord.client.from("notifications").select("kind").eq("kind", "new_update")).length).toBe(1);
  });

  it("unassigned tasks due soon are escalated once to leads", async () => {
    const { owner, circleId } = await circleWithMembers();
    const coord = await makeUser("Coord");
    await join(owner, circleId, coord, "coordinator");
    ok(await owner.client.from("tasks").insert({ circle_id: circleId, title: "Soon", created_by: owner.id, due_at: new Date(Date.now() + 3600e3).toISOString() }));
    expect(ok(await coord.client.rpc("escalate_unassigned_tasks", { p_circle: circleId }))).toBe(1);
    expect(ok(await coord.client.rpc("escalate_unassigned_tasks", { p_circle: circleId }))).toBe(0);
    const n = ok(await owner.client.from("notifications").select("kind").eq("kind", "unassigned_tasks"));
    expect(n.length).toBe(1);
  });
});

describe("audit trail", () => {
  it("records permission and membership changes and cannot be written by clients", async () => {
    const { owner, circleId } = await circleWithMembers();
    const m = await makeUser("M");
    await join(owner, circleId, m, "member");
    const actions = ok(await owner.client.from("audit_events").select("action").eq("circle_id", circleId)).map((r: any) => r.action);
    expect(actions).toEqual(expect.arrayContaining(["circle_created", "permission_granted", "invitation_created", "invitation_accepted"]));
    const forge = await owner.client.from("audit_events").insert({ circle_id: circleId, action: "fake" });
    expect(forge.error).not.toBeNull();
    const del = await owner.client.from("audit_events").delete().eq("circle_id", circleId).select();
    expect(del.data ?? []).toEqual([]);
    ok(await owner.client.rpc("log_view", { p_circle: circleId, p_area: "contacts" }));
    ok(await owner.client.rpc("log_view", { p_circle: circleId, p_area: "contacts" }));
    const views = ok(await owner.client.from("audit_events").select("id").eq("circle_id", circleId).eq("action", "viewed"));
    expect(views.length).toBe(1);
  });
});

describe("leaving and deletion", () => {
  it("owner must hand over before leaving a shared circle; members can always leave", async () => {
    const { owner, circleId } = await circleWithMembers();
    const coord = await makeUser("Coord");
    await join(owner, circleId, coord, "coordinator");
    expect((await owner.client.rpc("leave_circle", { p_circle: circleId })).error?.message).toMatch(/hand over/);
    ok(await coord.client.rpc("leave_circle", { p_circle: circleId }));
    expect(ok(await coord.client.from("care_circles").select("id").eq("id", circleId))).toEqual([]);
  });

  it("transfer of ownership requires the new owner to be a coordinator or recipient", async () => {
    const { owner, circleId } = await circleWithMembers();
    const member = await makeUser("Member");
    const coord = await makeUser("Coord");
    await join(owner, circleId, member, "member");
    await join(owner, circleId, coord, "coordinator");
    expect((await owner.client.rpc("transfer_ownership", { p_circle: circleId, p_new_owner: member.id })).error).not.toBeNull();
    expect((await coord.client.rpc("transfer_ownership", { p_circle: circleId, p_new_owner: coord.id })).error).not.toBeNull();
    ok(await owner.client.rpc("transfer_ownership", { p_circle: circleId, p_new_owner: coord.id }));
    ok(await owner.client.rpc("leave_circle", { p_circle: circleId }));
  });

  it("deleting a circle needs the exact name and removes all its content", async () => {
    const { owner, circleId } = await circleWithMembers();
    await seedContent(owner, circleId);
    expect((await owner.client.rpc("delete_circle", { p_circle: circleId, p_confirm_name: "wrong" })).error).not.toBeNull();
    ok(await owner.client.rpc("delete_circle", { p_circle: circleId, p_confirm_name: "Test circle" }));
    for (const table of ["tasks", "updates", "contacts", "important_info", "appointments", "circle_members"]) {
      expect(ok(await admin.from(table).select("id").eq("circle_id", circleId)), table).toEqual([]);
    }
    const audit = ok(await admin.from("audit_events").select("action, circle_id").eq("circle_ref", circleId).eq("action", "circle_deleted"));
    expect(audit).toHaveLength(1);
  });

  it("account deletion erases authored content and removes the account", async () => {
    const { owner, circleId } = await circleWithMembers();
    const member = await makeUser("Member");
    await join(owner, circleId, member, "member");
    const post = ok(await member.client.from("updates").insert({ circle_id: circleId, author_id: member.id, body: "my words" }).select().single());

    // An owner with other people in the circle is blocked.
    expect((await owner.client.rpc("prepare_account_deletion")).error?.message).toMatch(/Hand over ownership/);

    ok(await member.client.rpc("prepare_account_deletion"));
    expect((await admin.auth.admin.deleteUser(member.id)).error).toBeNull();
    const row = ok(await admin.from("updates").select("body, author_id").eq("id", post.id).single());
    expect(row).toEqual({ body: null, author_id: null });
    expect(ok(await admin.from("circle_members").select("id").eq("user_id", member.id))).toEqual([]);
    expect(ok(await admin.from("profiles").select("id").eq("id", member.id))).toEqual([]);
  });
});

describe("admin and support", () => {
  it("service health is admin-only and contains no circle content", async () => {
    const user = await makeUser("User");
    expect((await user.client.rpc("admin_service_health")).error).not.toBeNull();
    expect((await user.client.rpc("admin_list_support_cases")).error).not.toBeNull();
    const adminUser = await makeUser("Admin");
    ok(await admin.from("platform_admins").insert({ user_id: adminUser.id }));
    const health = ok(await adminUser.client.rpc("admin_service_health")) as Record<string, unknown>;
    expect(health.database).toBe("ok");
    expect(JSON.stringify(health)).not.toMatch(/Test circle|Mum/);
  });

  it("support requests are private and rate limited", async () => {
    const a = await makeUser("A");
    const b = await makeUser("B");
    ok(await a.client.rpc("create_support_case", { p_category: "account", p_message: "Cannot sign in on my tablet" }));
    expect(ok(await b.client.from("support_cases").select("id"))).toEqual([]);
    for (let i = 0; i < 4; i++) ok(await a.client.rpc("create_support_case", { p_category: "other", p_message: `Message ${i}` }));
    expect((await a.client.rpc("create_support_case", { p_category: "other", p_message: "One too many" })).error?.message).toMatch(/Too many/);
  });
});
