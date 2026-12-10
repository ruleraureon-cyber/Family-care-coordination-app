"use server";

/**
 * Server actions for circle content. Every action:
 *  1. validates input with Zod,
 *  2. runs as the signed-in user so database RLS and functions decide what is allowed,
 *  3. reports success only after the database confirms the change.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action";
import { badRequest, dbError, idFrom, parseForm } from "@/lib/run";
import {
  appointmentSchema, availabilitySchema, commentSchema, contactSchema, createCircleSchema, infoSchema,
  inviteSchema, permissionSchema, taskSchema, updateSchema,
} from "@/lib/validation";
import { publicEnv } from "@/lib/env";

async function client() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/auth/sign-in");
  return { supabase, user: data.user };
}

const base = (circleId: string) => `/circles/${circleId}`;

// ---------------------------------------------------------------------------
// Circle lifecycle
// ---------------------------------------------------------------------------
export async function createCircle(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const p = parseForm(createCircleSchema, formData);
  if (!p.ok) return p.result;
  const { supabase } = await client();
  const { data, error } = await supabase.rpc("create_circle", {
    p_name: p.data.name, p_recipient_name: p.data.recipientName, p_setup_for: p.data.setupFor, p_scope_acknowledged: p.data.scopeAcknowledged,
  });
  if (error) return dbError(error);
  redirect(`${base(data as string)}/consent?welcome=1`);
}

export async function renameCircle(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const p = parseForm(z.object({ name: z.string().trim().min(1, "Please enter a name").max(80), recipientName: z.string().trim().min(1, "Please enter a name").max(80) }), formData);
  if (!circleId) return badRequest;
  if (!p.ok) return p.result;
  const { supabase } = await client();
  const { data, error } = await supabase.from("care_circles").update({ name: p.data.name, recipient_display_name: p.data.recipientName }).eq("id", circleId).select("id");
  if (error) return dbError(error);
  if (!data?.length) return { ok: false, message: "Only the owner or the care recipient can rename the circle." };
  revalidatePath(base(circleId), "layout");
  return { ok: true, message: "Saved." };
}

export async function leaveCircle(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  if (!circleId) return badRequest;
  const { supabase } = await client();
  const { error } = await supabase.rpc("leave_circle", { p_circle: circleId });
  if (error) return dbError(error);
  revalidatePath("/circles");
  redirect("/circles?left=1");
}

export async function deleteCircle(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  if (!circleId) return badRequest;
  const { supabase } = await client();
  const { error } = await supabase.rpc("delete_circle", { p_circle: circleId, p_confirm_name: String(formData.get("confirmName") ?? "") });
  if (error) return dbError(error);
  revalidatePath("/circles");
  redirect("/circles?deleted=1");
}

// ---------------------------------------------------------------------------
// Members and invitations
// ---------------------------------------------------------------------------
export async function createInvite(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  if (!circleId) return badRequest;
  const p = parseForm(inviteSchema, formData);
  if (!p.ok) return p.result;
  const { supabase } = await client();
  const { data, error } = await supabase.rpc("create_invitation", { p_circle: circleId, p_email: p.data.email, p_role: p.data.role, p_valid_days: p.data.validDays });
  if (error) return dbError(error);
  const token = (data as { token: string }[])[0].token;
  revalidatePath(`${base(circleId)}/members`);
  return {
    ok: true,
    message: `Invitation created for ${p.data.email}.`,
    data: { link: `${publicEnv().siteUrl}/invite/${token}`, email: p.data.email, days: String(p.data.validDays) },
  };
}

export async function revokeInvite(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const id = idFrom(formData, "invitationId");
  if (!circleId || !id) return badRequest;
  const { supabase } = await client();
  const { error } = await supabase.rpc("revoke_invitation", { p_invitation: id });
  if (error) return dbError(error);
  revalidatePath(`${base(circleId)}/members`);
  return { ok: true, message: "Invitation withdrawn." };
}

export async function acceptInvite(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const token = z.string().regex(/^[0-9a-f]{64}$/).safeParse(formData.get("token"));
  if (!token.success) return badRequest;
  const { supabase } = await client();
  const { data, error } = await supabase.rpc("accept_invitation", { p_token: token.data });
  if (error) return dbError(error);
  revalidatePath("/circles");
  redirect(`${base(data as string)}?joined=1`);
}

export async function changeRole(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const memberId = idFrom(formData, "memberId");
  const role = z.enum(["coordinator", "member", "readonly"]).safeParse(formData.get("role"));
  if (!circleId || !memberId || !role.success) return badRequest;
  const { supabase } = await client();
  const { error } = await supabase.rpc("change_member_role", { p_member: memberId, p_role: role.data });
  if (error) return dbError(error);
  revalidatePath(`${base(circleId)}/members`);
  return { ok: true, message: "Role updated." };
}

export async function removeMember(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const memberId = idFrom(formData, "memberId");
  if (!circleId || !memberId) return badRequest;
  const { supabase } = await client();
  const { error } = await supabase.rpc("remove_member", { p_member: memberId });
  if (error) return dbError(error);
  revalidatePath(base(circleId), "layout");
  return { ok: true, message: "Removed from the circle." };
}

export async function transferOwnership(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const userId = idFrom(formData, "userId");
  if (!circleId || !userId) return badRequest;
  const { supabase } = await client();
  const { error } = await supabase.rpc("transfer_ownership", { p_circle: circleId, p_new_owner: userId });
  if (error) return dbError(error);
  revalidatePath(base(circleId), "layout");
  return { ok: true, message: "Ownership handed over." };
}

// ---------------------------------------------------------------------------
// Recipient-led permissions
// ---------------------------------------------------------------------------
export async function recordPermission(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  if (!circleId) return badRequest;
  const p = parseForm(permissionSchema, formData, ["categories", "roles"]);
  if (!p.ok) return p.result;
  const { supabase } = await client();
  const { error } = await supabase.rpc("record_permission", {
    p_circle: circleId, p_purpose: p.data.purpose, p_categories: p.data.categories, p_roles: p.data.roles,
    p_basis: p.data.basis, p_review_by: p.data.reviewBy, p_attested: p.data.attested, p_notes: p.data.notes ?? null,
  });
  if (error) return dbError(error);
  revalidatePath(base(circleId), "layout");
  return { ok: true, message: "Permission recorded. Everyone in the circle can see what has been agreed." };
}

export async function revokePermission(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const id = idFrom(formData, "permissionId");
  if (!circleId || !id) return badRequest;
  const { supabase } = await client();
  const { error } = await supabase.rpc("revoke_permission", { p_permission: id });
  if (error) return dbError(error);
  revalidatePath(base(circleId), "layout");
  return { ok: true, message: "Permission withdrawn. Access has stopped." };
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------
function taskRow(d: ReturnType<typeof taskSchema.parse>) {
  return {
    title: d.title, category: d.category, description: d.description ?? null, location: d.location ?? null,
    due_at: d.dueAt, assignee_id: d.assigneeId, recurrence: d.recurrence, visibility: d.visibility,
  };
}

export async function createTask(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  if (!circleId) return badRequest;
  const p = parseForm(taskSchema, formData);
  if (!p.ok) return p.result;
  const { supabase, user } = await client();
  const row = taskRow(p.data);
  const selfAccept = row.assignee_id === user.id;
  const { data, error } = await supabase.from("tasks")
    .insert({ ...row, circle_id: circleId, created_by: user.id, assignment_status: selfAccept ? "accepted" : undefined })
    .select("id").single();
  if (error) return dbError(error);
  revalidatePath(base(circleId), "layout");
  redirect(`${base(circleId)}/tasks/${data.id}?created=1`);
}

export async function updateTask(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const taskId = idFrom(formData, "taskId");
  if (!circleId || !taskId) return badRequest;
  const p = parseForm(taskSchema, formData);
  if (!p.ok) return p.result;
  const { supabase, user } = await client();
  const { data: current } = await supabase.from("tasks").select("assignee_id, assignment_status").eq("id", taskId).single();
  const row = taskRow(p.data);
  // Keep the current acceptance if the assignee hasn't changed. A new assignee is a request
  // (the database enforces this too), unless you assigned it to yourself.
  const status = current && current.assignee_id === row.assignee_id ? current.assignment_status : row.assignee_id === user.id ? "accepted" : "pending";
  const { data, error } = await supabase.from("tasks")
    .update({ ...row, assignment_status: status })
    .eq("id", taskId).select("id");
  if (error) return dbError(error);
  if (!data?.length) return { ok: false, message: "You can't edit this task." };
  revalidatePath(base(circleId), "layout");
  return { ok: true, message: "Task saved." };
}

const simpleTaskAction = (fn: (s: Awaited<ReturnType<typeof client>>["supabase"], taskId: string, fd: FormData) => PromiseLike<{ error: unknown }>, msg: string) =>
  async (_: ActionResult, formData: FormData): Promise<ActionResult> => {
    const circleId = idFrom(formData, "circleId");
    const taskId = idFrom(formData, "taskId");
    if (!circleId || !taskId) return badRequest;
    const { supabase } = await client();
    const { error } = await fn(supabase, taskId, formData);
    if (error) return dbError(error);
    revalidatePath(base(circleId), "layout");
    return { ok: true, message: msg };
  };

export const acceptTask = simpleTaskAction((s, id) => s.rpc("respond_to_task", { p_task: id, p_accept: true }), "Thank you — you've accepted this task.");
export const declineTask = simpleTaskAction((s, id) => s.rpc("respond_to_task", { p_task: id, p_accept: false }), "Declined. The coordinators have been told it needs someone.");
export const volunteerTask = simpleTaskAction((s, id) => s.rpc("volunteer_for_task", { p_task: id }), "Thank you — it's yours.");
export const completeTask = simpleTaskAction(
  (s, id, fd) => s.rpc("complete_task", { p_task: id, p_note: String(fd.get("note") ?? "").slice(0, 500) || null }),
  "Marked as done.",
);
export const cancelTask = simpleTaskAction(async (s, id) => {
  const r = await s.from("tasks").update({ status: "cancelled" }).eq("id", id).select("id");
  return { error: r.error ?? (r.data?.length ? null : { code: "42501" }) };
}, "Task cancelled.");
export const reaskTask = simpleTaskAction(async (s, id) => {
  const r = await s.from("tasks").update({ assignment_status: "pending" }).eq("id", id).eq("assignment_status", "declined").select("id");
  return { error: r.error ?? (r.data?.length ? null : { code: "42501" }) };
}, "Asked again.");

export async function deleteTask(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const taskId = idFrom(formData, "taskId");
  if (!circleId || !taskId) return badRequest;
  const { supabase } = await client();
  const { data, error } = await supabase.from("tasks").delete().eq("id", taskId).select("id");
  if (error) return dbError(error);
  if (!data?.length) return { ok: false, message: "You can't delete this task." };
  revalidatePath(base(circleId), "layout");
  redirect(`${base(circleId)}/tasks?deleted=1`);
}

// ---------------------------------------------------------------------------
// Appointments
// ---------------------------------------------------------------------------
function apptRow(d: ReturnType<typeof appointmentSchema.parse>) {
  return {
    title: d.title, starts_at: d.startsAt!, ends_at: d.endsAt, location: d.location ?? null,
    official_contact_phone: d.officialContactPhone ?? null, transport_needed: d.transportNeeded,
    transport_notes: d.transportNotes ?? null, companion_id: d.companionId,
    organisational_notes: d.organisationalNotes ?? null, visibility: d.visibility,
  };
}

export async function createAppointment(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  if (!circleId) return badRequest;
  const p = parseForm(appointmentSchema, formData);
  if (!p.ok) return p.result;
  const { supabase, user } = await client();
  const row = apptRow(p.data);
  const { error } = await supabase.from("appointments").insert({
    ...row, circle_id: circleId, created_by: user.id, companion_status: row.companion_id === user.id ? "accepted" : undefined,
  });
  if (error) return dbError(error);
  revalidatePath(base(circleId), "layout");
  return { ok: true, message: "Appointment added." };
}

export async function updateAppointment(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const id = idFrom(formData, "appointmentId");
  if (!circleId || !id) return badRequest;
  const p = parseForm(appointmentSchema, formData);
  if (!p.ok) return p.result;
  const { supabase } = await client();
  const { data: current } = await supabase.from("appointments").select("companion_id, companion_status").eq("id", id).single();
  const row = apptRow(p.data);
  const { data, error } = await supabase.from("appointments")
    .update({ ...row, companion_status: current && current.companion_id === row.companion_id ? current.companion_status : "pending" })
    .eq("id", id).select("id");
  if (error) return dbError(error);
  if (!data?.length) return { ok: false, message: "You can't edit this appointment." };
  revalidatePath(base(circleId), "layout");
  return { ok: true, message: "Appointment saved." };
}

const simpleApptAction = (fn: (s: Awaited<ReturnType<typeof client>>["supabase"], id: string) => PromiseLike<{ error: unknown; data?: unknown }>, msg: string, mustAffect = false) =>
  async (_: ActionResult, formData: FormData): Promise<ActionResult> => {
    const circleId = idFrom(formData, "circleId");
    const id = idFrom(formData, "appointmentId");
    if (!circleId || !id) return badRequest;
    const { supabase } = await client();
    const { error, data } = await fn(supabase, id);
    if (error) return dbError(error);
    if (mustAffect && !(data as unknown[] | null)?.length) return { ok: false, message: "You can't change this appointment." };
    revalidatePath(base(circleId), "layout");
    return { ok: true, message: msg };
  };

export const acceptAppointment = simpleApptAction((s, id) => s.rpc("respond_to_appointment", { p_appt: id, p_accept: true }), "Thank you — you're going along.");
export const declineAppointment = simpleApptAction((s, id) => s.rpc("respond_to_appointment", { p_appt: id, p_accept: false }), "Declined. The coordinators have been told.");
export const volunteerAppointment = simpleApptAction((s, id) => s.rpc("volunteer_for_appointment", { p_appt: id }), "Thank you — you're going along.");
export const deleteAppointment = simpleApptAction((s, id) => s.from("appointments").delete().eq("id", id).select("id"), "Appointment deleted.", true);

// ---------------------------------------------------------------------------
// Updates and comments
// ---------------------------------------------------------------------------
export async function postUpdate(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  if (!circleId) return badRequest;
  const p = parseForm(updateSchema, formData);
  if (!p.ok) return p.result;
  const { supabase, user } = await client();
  const { error } = await supabase.from("updates").insert({ circle_id: circleId, author_id: user.id, body: p.data.body, visibility: p.data.visibility });
  if (error) return dbError(error);
  revalidatePath(`${base(circleId)}/updates`);
  return { ok: true, message: "Update posted." };
}

export async function editUpdate(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const id = idFrom(formData, "updateId");
  if (!circleId || !id) return badRequest;
  const p = parseForm(commentSchema.extend({ body: updateSchema.shape.body }), formData);
  if (!p.ok) return p.result;
  const { supabase } = await client();
  const { error } = await supabase.rpc("edit_update", { p_update: id, p_body: p.data.body });
  if (error) return dbError(error);
  revalidatePath(`${base(circleId)}/updates`);
  return { ok: true, message: "Update corrected." };
}

export async function deleteUpdate(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const id = idFrom(formData, "updateId");
  if (!circleId || !id) return badRequest;
  const { supabase } = await client();
  const { error } = await supabase.rpc("delete_update", { p_update: id });
  if (error) return dbError(error);
  revalidatePath(`${base(circleId)}/updates`);
  return { ok: true, message: "Update deleted." };
}

export async function postComment(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const updateId = idFrom(formData, "updateId");
  if (!circleId || !updateId) return badRequest;
  const p = parseForm(commentSchema, formData);
  if (!p.ok) return p.result;
  const { supabase, user } = await client();
  const { error } = await supabase.from("update_comments").insert({ circle_id: circleId, update_id: updateId, author_id: user.id, body: p.data.body });
  if (error) return dbError(error);
  revalidatePath(`${base(circleId)}/updates`);
  return { ok: true, message: "Comment added." };
}

export async function deleteComment(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const id = idFrom(formData, "commentId");
  if (!circleId || !id) return badRequest;
  const { supabase } = await client();
  const { error } = await supabase.rpc("delete_comment", { p_comment: id });
  if (error) return dbError(error);
  revalidatePath(`${base(circleId)}/updates`);
  return { ok: true, message: "Comment deleted." };
}

// ---------------------------------------------------------------------------
// Contacts and important information
// ---------------------------------------------------------------------------
export async function saveContact(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  if (!circleId) return badRequest;
  const id = idFrom(formData, "contactId");
  const p = parseForm(contactSchema, formData);
  if (!p.ok) return p.result;
  const { supabase, user } = await client();
  const row = {
    name: p.data.name, relationship: p.data.relationship ?? null, phone: p.data.phone ?? null, email: p.data.email ?? null,
    notes: p.data.notes ?? null, is_emergency_contact: p.data.isEmergencyContact, visibility: p.data.visibility,
  };
  const res = id
    ? await supabase.from("contacts").update(row).eq("id", id).select("id")
    : await supabase.from("contacts").insert({ ...row, circle_id: circleId, created_by: user.id }).select("id");
  if (res.error) return dbError(res.error);
  if (!res.data?.length) return { ok: false, message: "You can't change this contact." };
  revalidatePath(`${base(circleId)}/contacts`);
  return { ok: true, message: id ? "Contact saved." : "Contact added." };
}

export async function deleteContact(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const id = idFrom(formData, "contactId");
  if (!circleId || !id) return badRequest;
  const { supabase } = await client();
  const { data, error } = await supabase.from("contacts").delete().eq("id", id).select("id");
  if (error) return dbError(error);
  if (!data?.length) return { ok: false, message: "You can't delete this contact." };
  revalidatePath(`${base(circleId)}/contacts`);
  return { ok: true, message: "Contact deleted." };
}

export async function saveInfo(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  if (!circleId) return badRequest;
  const id = idFrom(formData, "infoId");
  const p = parseForm(infoSchema, formData);
  if (!p.ok) return p.result;
  const { supabase, user } = await client();
  const row = { kind: p.data.kind, label: p.data.label, body: p.data.body ?? null, visibility: p.data.visibility };
  const res = id
    ? await supabase.from("important_info").update(row).eq("id", id).select("id")
    : await supabase.from("important_info").insert({ ...row, circle_id: circleId, created_by: user.id }).select("id");
  if (res.error) return dbError(res.error);
  if (!res.data?.length) return { ok: false, message: "You can't change this item." };
  revalidatePath(`${base(circleId)}/info`);
  return { ok: true, message: "Saved." };
}

export async function toggleInfoDone(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const id = idFrom(formData, "infoId");
  if (!circleId || !id) return badRequest;
  const { supabase } = await client();
  const { data, error } = await supabase.from("important_info").update({ is_done: formData.get("done") === "true" }).eq("id", id).select("id");
  if (error) return dbError(error);
  if (!data?.length) return { ok: false, message: "You can't change this item." };
  revalidatePath(`${base(circleId)}/info`);
  return { ok: true, message: "Updated." };
}

export async function deleteInfo(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const id = idFrom(formData, "infoId");
  if (!circleId || !id) return badRequest;
  const { supabase } = await client();
  const { data, error } = await supabase.from("important_info").delete().eq("id", id).select("id");
  if (error) return dbError(error);
  if (!data?.length) return { ok: false, message: "You can't delete this item." };
  revalidatePath(`${base(circleId)}/info`);
  return { ok: true, message: "Deleted." };
}

// ---------------------------------------------------------------------------
// Availability (rota)
// ---------------------------------------------------------------------------
export async function setAvailability(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  if (!circleId) return badRequest;
  const p = parseForm(availabilitySchema, formData);
  if (!p.ok) return p.result;
  const { supabase, user } = await client();
  const { error } = await supabase.from("availability").upsert(
    { circle_id: circleId, user_id: user.id, day: p.data.day, is_available: p.data.isAvailable, note: p.data.note ?? null },
    { onConflict: "circle_id,user_id,day" },
  );
  if (error) return dbError(error);
  revalidatePath(`${base(circleId)}/rota`);
  return { ok: true, message: "Availability saved." };
}

export async function clearAvailability(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const circleId = idFrom(formData, "circleId");
  const id = idFrom(formData, "availabilityId");
  if (!circleId || !id) return badRequest;
  const { supabase } = await client();
  const { error } = await supabase.from("availability").delete().eq("id", id);
  if (error) return dbError(error);
  revalidatePath(`${base(circleId)}/rota`);
  return { ok: true, message: "Cleared." };
}
