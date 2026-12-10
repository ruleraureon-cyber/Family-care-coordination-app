import Link from "next/link";
import { notFound } from "next/navigation";
import { getCircle } from "@/lib/circle";
import { Alert, ButtonLink, EmptyState, PageHeader } from "@/components/ui";
import { AssignmentBadge, CATEGORY_NAMES, TaskStatusBadge } from "@/components/status";
import { ActionButton } from "@/components/form";
import { volunteerTask } from "@/app/actions/circle";
import { formatDateTime } from "@/lib/format";

const FILTERS: [string, string][] = [["open", "All open"], ["uncovered", "Not covered"], ["mine", "Mine"], ["done", "Done"], ["cancelled", "Cancelled"]];

export default async function Tasks({ params, searchParams }: { params: Promise<{ circleId: string }>; searchParams: Promise<Record<string, string>> }) {
  const { circleId } = await params;
  const sp = await searchParams;
  const filter = FILTERS.some(([f]) => f === sp.filter) ? sp.filter : "open";
  const c = await getCircle(circleId);
  if (!c.access.tasks) notFound();

  let q = c.supabase.from("tasks").select("*").eq("circle_id", circleId);
  if (filter === "done" || filter === "cancelled") q = q.eq("status", filter).order("updated_at", { ascending: false }).limit(100);
  else {
    q = q.eq("status", "open").order("due_at", { nullsFirst: false });
    if (filter === "uncovered") q = q.neq("assignment_status", "accepted");
    if (filter === "mine") q = q.eq("assignee_id", c.user.id);
  }
  const { data: tasks } = await q;

  return (
    <div>
      <PageHeader title="Tasks" intro="A task is only covered when the person asked has accepted it.">
        {c.isLead && <ButtonLink href={`/circles/${circleId}/tasks/new`}>Add a task</ButtonLink>}
      </PageHeader>
      {sp.deleted && <div className="mb-4"><Alert tone="success" role="status">Task deleted.</Alert></div>}
      <nav aria-label="Filter tasks" className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map(([f, label]) => (
          <Link key={f} href={`?filter=${f}`} aria-current={f === filter ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-sm ${f === filter ? "border-teal-900 bg-teal-900 text-white" : "border-slate-500 bg-white"}`}>{label}</Link>
        ))}
      </nav>
      {(tasks ?? []).length === 0 ? <EmptyState>No tasks here.</EmptyState> : (
        <ul className="space-y-3">
          {tasks!.map((t) => (
            <li key={t.id} className="rounded-md border border-slate-300 bg-white p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Link href={`/circles/${circleId}/tasks/${t.id}`} className="font-medium underline">{t.title}</Link>
                  <p className="text-sm text-slate-700">{CATEGORY_NAMES[t.category]} · {formatDateTime(t.due_at)}{t.recurrence !== "none" ? ` · repeats ${t.recurrence}` : ""}{t.visibility === "coordinators" ? " · coordinators only" : ""}</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <TaskStatusBadge status={t.status} dueAt={t.due_at} />
                    {t.status === "open" && <AssignmentBadge status={t.assignment_status} name={c.nameOf(t.assignee_id)} />}
                  </div>
                </div>
                {t.status === "open" && c.isHelper && (t.assignment_status === "unassigned" || t.assignment_status === "declined") && (
                  <ActionButton action={volunteerTask} fields={{ circleId, taskId: t.id }}>I&apos;ll do it</ActionButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
