import { notFound } from "next/navigation";
import { getCircle } from "@/lib/circle";
import { PageHeader, EmptyState } from "@/components/ui";
import { formatDateTime } from "@/lib/format";

const ACTION_TEXT: Record<string, string> = {
  circle_created: "created the circle", circle_exported: "exported the whole circle", ownership_transferred: "transferred ownership",
  invitation_created: "created an invitation", invitation_revoked: "withdrew an invitation", invitation_accepted: "joined via invitation",
  permission_granted: "recorded a sharing permission", permission_revoked: "withdrew a sharing permission", role_changed: "changed someone's role",
  member_removed: "removed someone", member_left: "left the circle", member_deleted_account: "deleted their account", update_deleted: "deleted an update",
  viewed: "viewed", insert_contact: "added a contact", update_contact: "edited a contact", delete_contact: "deleted a contact",
  insert_important_info: "added important information", update_important_info: "edited important information", delete_important_info: "deleted important information",
  insert_appointment: "added an appointment", delete_appointment: "deleted an appointment", delete_task: "deleted a task",
};

export default async function History({ params, searchParams }: { params: Promise<{ circleId: string }>; searchParams: Promise<Record<string, string>> }) {
  const { circleId } = await params;
  const page = Math.max(0, parseInt((await searchParams).page ?? "0", 10) || 0);
  const c = await getCircle(circleId);
  if (!c.isLead) notFound();
  await c.supabase.rpc("log_view", { p_circle: circleId, p_area: "access_history" });
  const { data: events } = await c.supabase.from("audit_events").select("*").eq("circle_id", circleId).order("created_at", { ascending: false }).range(page * 100, page * 100 + 99);

  return (
    <div>
      <PageHeader title="Access and change history" intro="Who changed sharing, membership and sensitive information, and who viewed contacts, information and this history. Entries cannot be edited or deleted." />
      {(events ?? []).length === 0 ? <EmptyState>No entries.</EmptyState> : (
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">History entries, newest first</caption>
          <thead><tr className="border-b border-slate-400 text-left"><th scope="col" className="py-2 pr-2">When</th><th scope="col" className="py-2 pr-2">Who</th><th scope="col" className="py-2">What</th></tr></thead>
          <tbody>
            {events!.map((e) => (
              <tr key={e.id} className="border-b border-slate-200">
                <td className="py-2 pr-2 whitespace-nowrap">{formatDateTime(e.created_at)}</td>
                <td className="py-2 pr-2">{e.actor_id ? c.nameOf(e.actor_id) : "System"}</td>
                <td className="py-2">{ACTION_TEXT[e.action] ?? e.action}{e.action === "viewed" ? ` ${String(e.target_type).replace("_", " ")}` : ""}
                  {(e.action === "role_changed" || e.action === "member_removed" || e.action === "member_left") && e.target_id ? ` (${c.nameOf(e.target_id)})` : ""}
                  {e.action === "role_changed" ? `: ${e.detail.from} → ${e.detail.to}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <nav aria-label="History pages" className="mt-4 flex gap-4">
        {page > 0 && <a className="underline" href={`?page=${page - 1}`}>Newer</a>}
        {(events ?? []).length === 100 && <a className="underline" href={`?page=${page + 1}`}>Older</a>}
      </nav>
    </div>
  );
}
