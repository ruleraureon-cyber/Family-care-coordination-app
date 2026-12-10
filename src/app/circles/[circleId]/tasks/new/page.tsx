import { notFound } from "next/navigation";
import { getCircle } from "@/lib/circle";
import { PageHeader } from "@/components/ui";
import { TaskForm } from "@/components/task-form";
import { createTask } from "@/app/actions/circle";

export default async function NewTask({ params }: { params: Promise<{ circleId: string }> }) {
  const { circleId } = await params;
  const c = await getCircle(circleId);
  if (!c.access.tasks || !c.isLead) notFound();
  return (
    <div className="max-w-2xl">
      <PageHeader title="Add a task" />
      <TaskForm action={createTask} circleId={circleId} members={c.members} submitLabel="Add task" />
    </div>
  );
}
