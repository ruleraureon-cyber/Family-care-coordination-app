"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionResult } from "@/lib/action";
import { badRequest, dbError, idFrom, parseForm } from "@/lib/run";
import { notificationPrefsSchema, profileSchema, supportSchema } from "@/lib/validation";

async function client() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/auth/sign-in");
  return { supabase, user: data.user };
}

export async function updateProfile(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const p = parseForm(profileSchema, formData);
  if (!p.ok) return p.result;
  const { supabase, user } = await client();
  const { error } = await supabase.from("profiles").update({ display_name: p.data.displayName }).eq("id", user.id);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Name saved." };
}

export async function updateNotificationPrefs(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const p = parseForm(notificationPrefsSchema, formData);
  if (!p.ok) return p.result;
  const { supabase, user } = await client();
  const { error } = await supabase.from("notification_prefs").upsert({
    user_id: user.id, discreet: p.data.discreet, notify_task_requests: p.data.notifyTaskRequests,
    notify_updates: p.data.notifyUpdates, notify_circle_changes: p.data.notifyCircleChanges, updated_at: new Date().toISOString(),
  });
  if (error) return dbError(error);
  revalidatePath("/account");
  return { ok: true, message: "Notification settings saved." };
}

export async function startMfaEnrollment(): Promise<ActionResult> {
  const { supabase } = await client();
  // Remove any half-finished enrolment first.
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const f of factors?.all ?? []) {
    if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}` });
  if (error || !data) return { ok: false, message: "We couldn't start set-up. Please try again." };
  return { ok: true, data: { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret } };
}

export async function confirmMfaEnrollment(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const factorId = String(formData.get("factorId") ?? "");
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!factorId || !/^\d{6}$/.test(code)) return { ok: false, errors: { code: "Enter the 6-digit code from your app" } };
  const { supabase } = await client();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { ok: false, errors: { code: "That code didn't work. Please try again." } };
  revalidatePath("/account");
  return { ok: true, message: "Two-step verification is on." };
}

export async function removeMfa(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const factorId = String(formData.get("factorId") ?? "");
  const { supabase } = await client();
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) return { ok: false, message: "To remove two-step verification you must have signed in with it during this session." };
  revalidatePath("/account");
  return { ok: true, message: "Two-step verification removed." };
}

export async function deleteAccount(_: ActionResult, formData: FormData): Promise<ActionResult> {
  if (formData.get("confirm") !== "DELETE") return { ok: false, errors: { confirm: "Type DELETE in capitals to confirm" } };
  const password = String(formData.get("password") ?? "");
  const { supabase, user } = await client();
  // Re-authenticate before an irreversible action.
  const { error: authError } = await supabase.auth.signInWithPassword({ email: user.email!, password });
  if (authError) return { ok: false, errors: { password: "That password is not correct" } };
  const { error } = await supabase.rpc("prepare_account_deletion");
  if (error) return dbError(error);
  const { error: delError } = await createAdminClient().auth.admin.deleteUser(user.id);
  if (delError) return { ok: false, message: "Your content was removed but the account could not be deleted. Please contact support." };
  await supabase.auth.signOut();
  redirect("/?account_deleted=1");
}

export async function markNotificationRead(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const id = idFrom(formData, "notificationId");
  if (!id) return badRequest;
  const { supabase } = await client();
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function markAllNotificationsRead(): Promise<ActionResult> {
  const { supabase } = await client();
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "All marked as read." };
}

export async function clearNotifications(): Promise<ActionResult> {
  const { supabase, user } = await client();
  const { error } = await supabase.from("notifications").delete().eq("user_id", user.id);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Notifications cleared." };
}

export async function createSupportCase(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const p = parseForm(supportSchema, formData);
  if (!p.ok) return p.result;
  const { supabase } = await client();
  const { error } = await supabase.rpc("create_support_case", { p_category: p.data.category, p_message: p.data.message });
  if (error) return dbError(error);
  revalidatePath("/support");
  return { ok: true, message: "Sent. We aim to reply within 2 working days. We are not an emergency service — if anyone is in danger, call 999." };
}

export async function setSupportStatus(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const id = idFrom(formData, "caseId");
  const status = z.enum(["open", "in_progress", "closed"]).safeParse(formData.get("status"));
  if (!id || !status.success) return badRequest;
  const { supabase } = await client();
  const { error } = await supabase.rpc("admin_set_support_status", { p_case: id, p_status: status.data });
  if (error) return dbError(error);
  revalidatePath("/admin");
  return { ok: true, message: "Updated." };
}
