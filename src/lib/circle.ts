import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";

export type Role = "recipient" | "coordinator" | "member" | "readonly";
export type Category = "tasks" | "appointments" | "updates" | "contacts" | "important_info";
export type Member = { id: string; user_id: string; role: Role; status: string; joined_at: string; display_name: string };

export const ROLE_LABEL: Record<Role, string> = {
  recipient: "Care recipient",
  coordinator: "Coordinator",
  member: "Member",
  readonly: "Read-only helper",
};
export const CATEGORY_LABEL: Record<Category, string> = {
  tasks: "Tasks and rota",
  appointments: "Appointments and transport",
  updates: "Family updates",
  contacts: "Important contacts",
  important_info: "Important information and documents",
};

/**
 * Loads a circle for the signed-in user. Returns 404 for circles the user is not in,
 * so the existence of other circles is never revealed. The `access` map is for display
 * only: the database enforces the same rules independently.
 */
export async function getCircle(circleId: string) {
  if (!z.uuid().safeParse(circleId).success) notFound();
  const { supabase, user } = await requireUser(`/circles/${circleId}`);
  const { data: circle } = await supabase.from("care_circles").select("*").eq("id", circleId).maybeSingle();
  if (!circle) notFound();

  const [{ data: memberRows }, { data: permissions }] = await Promise.all([
    supabase.from("circle_members").select("id, user_id, role, status, joined_at").eq("circle_id", circleId).eq("status", "active").order("joined_at"),
    supabase.from("recipient_permissions").select("*").eq("circle_id", circleId).order("granted_at", { ascending: false }),
  ]);
  const ids = (memberRows ?? []).map((m) => m.user_id);
  const { data: profiles } = ids.length
    ? await supabase.from("profiles").select("id, display_name").in("id", ids)
    : { data: [] as { id: string; display_name: string }[] };
  const nameOf = new Map((profiles ?? []).map((p) => [p.id, p.display_name]));
  const members: Member[] = (memberRows ?? []).map((m) => ({ ...m, role: m.role as Role, display_name: nameOf.get(m.user_id) ?? "Former member" }));

  const me = members.find((m) => m.user_id === user.id);
  if (!me) notFound();
  const role = me.role;
  const active = (permissions ?? []).filter((p) => !p.revoked_at);
  const access = Object.fromEntries(
    (["tasks", "appointments", "updates", "contacts", "important_info"] as Category[]).map((c) => [
      c,
      role === "recipient" || active.some((p) => (p.data_categories as string[]).includes(c) && (p.shared_with_roles as string[]).includes(role)),
    ]),
  ) as Record<Category, boolean>;

  const isOwner = circle.owner_id === user.id;
  const isLead = role === "recipient" || role === "coordinator";
  const recipientJoined = members.some((m) => m.role === "recipient");
  const reviewDue = active.filter((p) => p.review_by < new Date().toISOString().slice(0, 10));

  return {
    supabase, user, circle, members, permissions: permissions ?? [], activePermissions: active, role, isOwner, isLead,
    isHelper: role !== "readonly", recipientJoined, access, reviewDue,
    nameOf: (id: string | null) => (id ? nameOf.get(id) ?? "Former member" : "Nobody yet"),
  };
}
