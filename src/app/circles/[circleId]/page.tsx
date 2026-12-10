import Link from "next/link";
import { daysFromNowIso } from "@/lib/clock";
import { getCircle } from "@/lib/circle";
import { Alert, ButtonLink, Card, EmptyState } from "@/components/ui";
import { AssignmentBadge, TaskStatusBadge } from "@/components/status";
import { ActionButton } from "@/components/form";
import { acceptTask, declineTask, acceptAppointment, declineAppointment } from "@/app/actions/circle";
import { formatDateTime } from "@/lib/format";

export default async function Dashboard({ params, searchParams }: { params: Promise<{ circleId: string }>; searchParams: Promise<Record<string, string>> }) {
  const { circleId } = await params;
  const sp = await searchParams;
  const c = await getCircle(circleId);
  const { supabase, user } = c;
  const soon = daysFromNowIso(7);

  if (c.access.tasks) await supabase.rpc("escalate_unassigned_tasks", { p_circle: circleId });

  const [tasksRes, apptRes, updatesRes, factorsRes] = await Promise.all([
    c.access.tasks ? supabase.from("tasks").select("*").eq("circle_id", circleId).eq("status", "open").order("due_at", { nullsFirst: false }) : Promise.resolve({ data: [] }),
    c.access.appointments ? supabase.from("appointments").select("*").eq("circle_id", circleId).gte("starts_at", new Date().toISOString()).lte("starts_at", soon).order("starts_at") : Promise.resolve({ data: [] }),
    c.access.updates ? supabase.from("updates").select("id, author_id, body, created_at").eq("circle_id", circleId).is("deleted_at", null).order("created_at", { ascending: false }).limit(3) : Promise.resolve({ data: [] }),
    supabase.auth.mfa.listFactors(),
  ]);
  const tasks = (tasksRes.data ?? []) as Record<string, string>[];
  const appts = (apptRes.data ?? []) as Record<string, string>[];
  const updates = (updatesRes.data ?? []) as Record<string, string>[];
  const myRequests = tasks.filter((t) => t.assignee_id === user.id && t.assignment_status === "pending");
  const myApptRequests = appts.filter((a) => a.companion_id === user.id && a.companion_status === "pending");
  const myAccepted = tasks.filter((t) => t.assignee_id === user.id && t.assignment_status === "accepted");
  const uncovered = tasks.filter((t) => t.assignment_status !== "accepted");
  const overdue = tasks.filter((t) => t.due_at && new Date(t.due_at) < new Date());
  const hasMfa = (factorsRes.data?.totp ?? []).some((f) => f.status === "verified");
  const noAccess = !Object.values(c.access).some(Boolean);

  return (
    <div className="space-y-6">
      <h1 className="sr-only">Overview</h1>
      {sp.joined && <Alert tone="success" role="status">Welcome — you&apos;ve joined this circle.</Alert>}
      {c.isLead && !hasMfa && (
        <Alert tone="warning" title="Protect this circle with two-step verification">
          As a {c.role === "recipient" ? "care recipient" : "coordinator"} you can manage people and sharing. Please <Link href="/account#mfa" className="underline">turn on two-step verification</Link>.
        </Alert>
      )}
      {c.activePermissions.length === 0 && c.role !== "recipient" && (
        <Alert tone="info" title="Nothing is shared yet">
          Information is only visible once {c.circle.recipient_display_name}&apos;s agreement to share it has been recorded. <Link href={`/circles/${circleId}/consent`} className="underline">Go to Sharing</Link>.
        </Alert>
      )}
      {c.reviewDue.length > 0 && c.isLead && (
        <Alert tone="warning" title="Sharing permissions are due for review">
          {c.reviewDue.length} permission{c.reviewDue.length > 1 ? "s are" : " is"} past the agreed review date. Please check with {c.circle.recipient_display_name} that they still agree. <Link href={`/circles/${circleId}/consent`} className="underline">Review sharing</Link>.
        </Alert>
      )}
      {noAccess && c.activePermissions.length > 0 && (
        <EmptyState>Nothing has been shared with your role yet. You can see who is in the circle and what has been agreed.</EmptyState>
      )}

      {(myRequests.length > 0 || myApptRequests.length > 0) && (
        <Card aria-labelledby="req-h">
          <h2 id="req-h" className="mb-3 text-lg font-semibold">You&apos;ve been asked to help</h2>
          <ul className="space-y-3">
            {myRequests.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div><Link href={`/circles/${circleId}/tasks/${t.id}`} className="font-medium underline">{t.title}</Link><p className="text-sm text-slate-700">{formatDateTime(t.due_at)}</p></div>
                <div className="flex gap-2">
                  <ActionButton action={acceptTask} fields={{ circleId, taskId: t.id }} variant="primary">Accept</ActionButton>
                  <ActionButton action={declineTask} fields={{ circleId, taskId: t.id }}>Decline</ActionButton>
                </div>
              </li>
            ))}
            {myApptRequests.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div><Link href={`/circles/${circleId}/appointments#appt-${a.id}`} className="font-medium underline">Go along to: {a.title}</Link><p className="text-sm text-slate-700">{formatDateTime(a.starts_at)}</p></div>
                <div className="flex gap-2">
                  <ActionButton action={acceptAppointment} fields={{ circleId, appointmentId: a.id }} variant="primary">Accept</ActionButton>
                  <ActionButton action={declineAppointment} fields={{ circleId, appointmentId: a.id }}>Decline</ActionButton>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {myAccepted.length > 0 && (
        <Card aria-labelledby="mine-h">
          <h2 id="mine-h" className="mb-3 text-lg font-semibold">You&apos;ve agreed to do</h2>
          <ul className="space-y-2">
            {myAccepted.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2">
                <Link href={`/circles/${circleId}/tasks/${t.id}`} className="underline">{t.title}</Link>
                <span className="text-sm text-slate-700">{formatDateTime(t.due_at)}</span>
                <TaskStatusBadge status={t.status} dueAt={t.due_at} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {c.access.tasks && (
        <Card aria-labelledby="unc-h">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="unc-h" className="text-lg font-semibold">Not covered yet ({uncovered.length})</h2>
            {c.isLead && <ButtonLink href={`/circles/${circleId}/tasks/new`} variant="secondary">Add a task</ButtonLink>}
          </div>
          {uncovered.length === 0 ? <p className="text-slate-700">Every open task has been accepted by someone.</p> : (
            <ul className="space-y-2">
              {uncovered.slice(0, 8).map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-2">
                  <Link href={`/circles/${circleId}/tasks/${t.id}`} className="underline">{t.title}</Link>
                  <span className="text-sm text-slate-700">{formatDateTime(t.due_at)}</span>
                  <AssignmentBadge status={t.assignment_status} name={c.nameOf(t.assignee_id)} />
                </li>
              ))}
            </ul>
          )}
          {overdue.length > 0 && (
            <div className="mt-4">
              <h3 className="font-semibold">Overdue ({overdue.length})</h3>
              <ul className="mt-1 space-y-1">
                {overdue.map((t) => <li key={t.id} className="flex flex-wrap gap-2"><Link href={`/circles/${circleId}/tasks/${t.id}`} className="underline">{t.title}</Link><TaskStatusBadge status={t.status} dueAt={t.due_at} /></li>)}
              </ul>
            </div>
          )}
        </Card>
      )}

      {c.access.appointments && (
        <Card aria-labelledby="appt-h">
          <h2 id="appt-h" className="mb-3 text-lg font-semibold">Appointments in the next 7 days</h2>
          {appts.length === 0 ? <p className="text-slate-700">None.</p> : (
            <ul className="space-y-2">
              {appts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{a.title}</span><span className="text-sm">{formatDateTime(a.starts_at)}</span>
                  <AssignmentBadge status={a.companion_status} name={c.nameOf(a.companion_id)} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {c.access.updates && (
        <Card aria-labelledby="upd-h">
          <h2 id="upd-h" className="mb-3 text-lg font-semibold">Latest updates</h2>
          {updates.length === 0 ? <p className="text-slate-700">No updates yet.</p> : (
            <ul className="space-y-2">
              {updates.map((u) => <li key={u.id}><span className="font-medium">{c.nameOf(u.author_id)}:</span> {u.body.length > 140 ? u.body.slice(0, 140) + "…" : u.body}</li>)}
            </ul>
          )}
          <p className="mt-2"><Link href={`/circles/${circleId}/updates`} className="underline">All updates</Link></p>
        </Card>
      )}
    </div>
  );
}
