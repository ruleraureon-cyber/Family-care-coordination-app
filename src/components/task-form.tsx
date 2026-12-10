import { ActionForm, SelectField, SubmitButton, TextAreaField, TextField } from "./form";
import { CATEGORY_NAMES } from "./status";
import type { ActionResult } from "@/lib/action";
import type { Member } from "@/lib/circle";
import { isoToLocalInput } from "@/lib/format";

type Task = { id: string; title: string; category: string; description: string | null; location: string | null; due_at: string | null; assignee_id: string | null; recurrence: string; visibility: string };

export function TaskForm({ action, circleId, members, task, submitLabel }: {
  action: (p: ActionResult, f: FormData) => Promise<ActionResult>; circleId: string; members: Member[]; task?: Task; submitLabel: string;
}) {
  const helpers = members.filter((m) => m.role !== "readonly");
  return (
    <ActionForm action={action}>
      <input type="hidden" name="circleId" value={circleId} />
      {task && <input type="hidden" name="taskId" value={task.id} />}
      <TextField name="title" label="What needs doing?" defaultValue={task?.title} maxLength={120} hint="For example 'Weekly food shop' or 'Lift to the optician'." />
      <SelectField name="category" label="Type of help" defaultValue={task?.category ?? "other"} options={Object.entries(CATEGORY_NAMES)} />
      <TextAreaField name="description" label="Details" optional defaultValue={task?.description ?? ""} maxLength={1000}
        hint="Practical details only. Please don't include medical information, codes or passwords." />
      <TextField name="location" label="Where" optional defaultValue={task?.location ?? ""} maxLength={200} />
      <TextField name="dueAt" label="When" optional type="datetime-local" defaultValue={isoToLocalInput(task?.due_at)} hint="UK time." />
      <SelectField name="recurrence" label="Repeat" defaultValue={task?.recurrence ?? "none"} options={[["none", "Does not repeat"], ["daily", "Every day"], ["weekly", "Every week"], ["fortnightly", "Every two weeks"], ["monthly", "Every month"]]}
        hint="Each new occurrence is sent as a fresh request. It only counts as covered once accepted." />
      <SelectField name="assigneeId" label="Ask someone to do it" optional defaultValue={task?.assignee_id ?? ""}
        options={[["", "Nobody yet — anyone can volunteer"], ...helpers.map((m) => [m.user_id, m.display_name] as [string, string])]}
        hint="They will be asked to accept or decline. The task is not covered until they accept." />
      <SelectField name="visibility" label="Who can see this task" defaultValue={task?.visibility ?? "circle"}
        options={[["circle", "Everyone this information is shared with"], ["coordinators", "Only coordinators and the care recipient (plus the person asked)"]]} />
      <SubmitButton>{submitLabel}</SubmitButton>
    </ActionForm>
  );
}
