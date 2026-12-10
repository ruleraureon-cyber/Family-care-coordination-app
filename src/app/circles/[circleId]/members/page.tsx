import { getCircle, ROLE_LABEL, type Role } from "@/lib/circle";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { ActionButton, ActionForm, SelectField, SubmitButton } from "@/components/form";
import { InviteForm } from "@/components/invite-form";
import { changeRole, createInvite, removeMember, revokeInvite, transferOwnership } from "@/app/actions/circle";
import { formatDate, formatDateTime } from "@/lib/format";

const ROLE_HELP: Record<Role, string> = {
  recipient: "The person being supported. Sees everything and controls sharing.",
  coordinator: "Manages tasks, appointments and invitations.",
  member: "Sees what is shared with members, and can accept and volunteer for tasks.",
  readonly: "Limited view of what is shared with read-only helpers. Cannot take on tasks.",
};

export default async function Members({ params }: { params: Promise<{ circleId: string }> }) {
  const { circleId } = await params;
  const c = await getCircle(circleId);
  await c.supabase.rpc("log_view", { p_circle: circleId, p_area: "members" });
  const { data: invites } = c.isLead
    ? await c.supabase.from("invitations").select("id, email, role, status, expires_at, created_at").eq("circle_id", circleId).order("created_at", { ascending: false }).limit(50)
    : { data: [] };
  const canManageRoles = c.isOwner || c.role === "recipient";
  const roleOptions: [string, string][] = [
    ...(canManageRoles ? [["coordinator", "Coordinator"] as [string, string]] : []),
    ["member", "Member"], ["readonly", "Read-only helper"],
    ...(c.isOwner && !c.recipientJoined ? [["recipient", `Care recipient (${c.circle.recipient_display_name})`] as [string, string]] : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="People in this circle" />
      <Card>
        <ul className="space-y-4">
          {c.members.map((m) => {
            const self = m.user_id === c.user.id;
            const isOwnerRow = m.user_id === c.circle.owner_id;
            const canRemove = !self && (c.role === "recipient" || (c.isOwner && m.role !== "recipient") || (c.role === "coordinator" && (m.role === "member" || m.role === "readonly")));
            return (
              <li key={m.id} className="border-b border-slate-200 pb-4">
                <p className="font-medium">{m.display_name}{self && " (you)"} <Badge>{ROLE_LABEL[m.role]}</Badge> {isOwnerRow && <Badge>Owner</Badge>}</p>
                <p className="text-sm text-slate-700">{ROLE_HELP[m.role]} Joined {formatDate(m.joined_at)}.</p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  {canManageRoles && !self && m.role !== "recipient" && !isOwnerRow && (
                    <ActionForm action={changeRole} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="circleId" value={circleId} />
                      <input type="hidden" name="memberId" value={m.id} />
                      <SelectField name="role" label={`Role for ${m.display_name}`} defaultValue={m.role} options={[["coordinator", "Coordinator"], ["member", "Member"], ["readonly", "Read-only helper"]]} />
                      <SubmitButton variant="secondary">Change role</SubmitButton>
                    </ActionForm>
                  )}
                  {c.isOwner && !self && (m.role === "coordinator" || m.role === "recipient") && (
                    <ActionButton action={transferOwnership} fields={{ circleId, userId: m.user_id }} confirm={`Make ${m.display_name} the owner? You will stay as a coordinator.`}>Make owner</ActionButton>
                  )}
                  {canRemove && (
                    <ActionButton action={removeMember} fields={{ circleId, memberId: m.id }} variant="danger" confirm={`Remove ${m.display_name} from the circle? They will lose access immediately.`}>Remove</ActionButton>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      {c.isLead && (
        <>
          <Card>
            <h2 className="mb-1 text-lg font-semibold">Invite someone</h2>
            <p className="mb-3 text-slate-700">Only invite people {c.circle.recipient_display_name} is happy to have involved. What they can see depends on the <a href={`/circles/${circleId}/consent`} className="underline">sharing permissions</a>.</p>
            <InviteForm action={createInvite} circleId={circleId} roleOptions={roleOptions} />
          </Card>
          <Card>
            <h2 className="mb-3 text-lg font-semibold">Invitations</h2>
            {(invites ?? []).length === 0 ? <EmptyState>No invitations yet.</EmptyState> : (
              <ul className="space-y-2">
                {invites!.map((i) => {
                  const expired = i.status === "pending" && new Date(i.expires_at) < new Date();
                  const label = expired ? "Expired" : { pending: "Waiting", accepted: "Accepted", revoked: "Withdrawn" }[i.status as string];
                  return (
                    <li key={i.id} className="flex flex-wrap items-center gap-2">
                      <span>{i.email}</span><Badge>{ROLE_LABEL[i.role as Role]}</Badge><Badge tone={i.status === "accepted" ? "good" : expired || i.status === "revoked" ? "bad" : "attention"}>{label}</Badge>
                      {i.status === "pending" && !expired && <span className="text-sm text-slate-700">expires {formatDateTime(i.expires_at)}</span>}
                      {i.status === "pending" && !expired && <ActionButton action={revokeInvite} fields={{ circleId, invitationId: i.id }}>Withdraw</ActionButton>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
