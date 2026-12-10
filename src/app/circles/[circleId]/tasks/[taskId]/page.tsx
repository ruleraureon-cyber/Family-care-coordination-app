import { notFound } from "next/navigation";
import { z } from "zod";
import { getCircle } from "@/lib/circle";
import { Alert, Card, DefinitionList, PageHeader } from "@/components/ui";
import { AssignmentBadge, CATEGORY_NAMES, TaskStatusBadge } from "@/components/status";
import { ActionButton, ActionForm, SubmitButton, TextAreaField } from "@/components/form";
import { TaskForm } from "@/components/task-form";
import { acceptTask, declineTask, volunteerTask, completeTask, cancelTask, deleteTask, updateTask, reaskTask } from "@/app/actions/circle";
import { formatDateTime } from "@/lib/format";

const EVENT_TEXT: Record<string, string> = {
  created: "created the task", requested: "asked someone to do it", accepted: "accepted", declined: "declined",
  volunteered: "volunteered", unassigned: "removed the person asked", completed: "marked it done", cancelled: "cancelled it",
  reopened: "reopened it", edited: "edited", pending: "asked again",
};

export default async function TaskDetail({ params, searchParams }: { params: Promise<{ circleId: string; taskId: string }>; searchParams: Promise<Record<string, string>> }) {
  const { circleId, taskId } = await params;
  const sp = await searchParams;
  if (!z.uuid().safeParse(taskId).success) notFound();
  const c = await getCircle(circleId);
  const { data: t } = await c.supabase.from("tasks").select("*").eq("id", taskId).eq("circle_id", circleId).maybeSingle();
  if (!t) notFound();
  const { data: events } = await c.supabase.from("task_events").select("*").eq("task_id", taskId).order("created_at");
  const mine = t.assignee_id === c.user.id;
  const open = t.status === "open";
  const fields = { circleId, taskId };

  return (
    <div className="space-y-6">
      <PageHeader title={t.title} />
      {sp.created && <Alert tone="success" role="status">Task added.{t.assignee_id && t.assignment_status === "pending" ? ` ${c.nameOf(t.assignee_id)} has been asked and needs to accept it.` : ""}</Alert>}
      <Card>
        <DefinitionList items={[
          ["Status", <span key="s" className="flex flex-wrap gap-2"><TaskStatusBadge status={t.status} dueAt={t.due_at} />{open && <AssignmentBadge status={t.assignment_status} name={c.nameOf(t.assignee_id)} />}</span>],
          ["Type", CATEGORY_NAMES[t.category]],
          ["When", formatDateTime(t.due_at)],
          ["Repeats", t.recurrence === "none" ? "No" : t.recurrence],
          ["Where", t.location ?? "—"],
          ["Details", t.description ? <span key="d" className="whitespace-pre-wrap">{t.description}</span> : "—"],
          ["Who can see it", t.visibility === "coordinators" ? "Coordinators, the care recipient and the person asked" : "Everyone this information is shared with"],
          ...(t.status === "done" ? [["Completed", `${formatDateTime(t.completed_at)} by ${c.nameOf(t.completed_by)}`] as [string, string]] : []),
          ...(t.completion_note ? [["Completion note", t.completion_note] as [string, string]] : []),
        ]} />
      </Card>

      {open && (
        <Card>
          <h2 className="mb-3 text-lg font-semibold">Actions</h2>
          <div className="flex flex-wrap gap-2">
            {mine && t.assignment_status === "pending" && <>
              <ActionButton action={acceptTask} fields={fields} variant="primary">Accept</ActionButton>
              <ActionButton action={declineTask} fields={fields}>Decline</ActionButton>
            </>}
            {mine && t.assignment_status === "accepted" && <ActionButton action={declineTask} fields={fields}>I can no longer do this</ActionButton>}
            {!mine && c.isHelper && (t.assignment_status === "unassigned" || t.assignment_status === "declined") && (
              <ActionButton action={volunteerTask} fields={fields} variant="primary">I&apos;ll do it</ActionButton>
            )}
            {c.isLead && t.assignment_status === "declined" && t.assignee_id && <ActionButton action={reaskTask} fields={fields}>Ask {c.nameOf(t.assignee_id)} again</ActionButton>}
            {c.isLead && <ActionButton action={cancelTask} fields={fields} confirm="Cancel this task?">Cancel task</ActionButton>}
          </div>
          {(mine || c.isLead) && (
            <div className="mt-4 border-t border-slate-200 pt-4">
              <ActionForm action={completeTask}>
                <input type="hidden" name="circleId" value={circleId} />
                <input type="hidden" name="taskId" value={taskId} />
                <TextAreaField name="note" label="Note when marking done" optional rows={2} maxLength={500} hint="For example 'Shopping put away, receipt on the side'." />
                <SubmitButton>Mark as done</SubmitButton>
              </ActionForm>
            </div>
          )}
        </Card>
      )}

      {c.isLead && open && (
        <Card>
          <details>
            <summary className="cursor-pointer text-lg font-semibold">Edit task</summary>
            <div className="mt-4"><TaskForm action={updateTask} circleId={circleId} members={c.members} task={t} submitLabel="Save changes" /></div>
          </details>
        </Card>
      )}

      <Card>
        <h2 className="mb-3 text-lg font-semibold">History</h2>
        <ol className="space-y-1">
          {(events ?? []).map((e) => (
            <li key={e.id} className="text-sm">
              <span className="text-slate-700">{formatDateTime(e.created_at)}</span> — {c.nameOf(e.actor_id)} {EVENT_TEXT[e.event_type] ?? e.event_type}
              {e.event_type === "edited" && Array.isArray(e.detail?.fields) ? ` (${e.detail.fields.join(", ")})` : ""}
              {(e.event_type === "requested") && e.detail?.assignee ? `: ${c.nameOf(e.detail.assignee)}` : ""}
            </li>
          ))}
        </ol>
      </Card>

      {c.isLead && (
        <ActionButton action={deleteTask} fields={fields} variant="danger" confirm="Delete this task and its history permanently?">Delete task</ActionButton>
      )}
    </div>
  );
}
