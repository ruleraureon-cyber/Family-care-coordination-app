import { notFound } from "next/navigation";
import { getCircle } from "@/lib/circle";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { ActionButton, ActionForm, SelectField, SubmitButton, TextAreaField } from "@/components/form";
import { deleteComment, deleteUpdate, editUpdate, postComment, postUpdate } from "@/app/actions/circle";
import { formatDateTime } from "@/lib/format";

export default async function Updates({ params }: { params: Promise<{ circleId: string }> }) {
  const { circleId } = await params;
  const c = await getCircle(circleId);
  if (!c.access.updates) notFound();
  const { data: updates } = await c.supabase.from("updates").select("*").eq("circle_id", circleId).order("created_at", { ascending: false }).limit(50);
  const ids = (updates ?? []).map((u) => u.id);
  const { data: comments } = ids.length ? await c.supabase.from("update_comments").select("*").in("update_id", ids).order("created_at") : { data: [] };

  return (
    <div className="space-y-6">
      <PageHeader title="Family updates" intro="Short practical updates for the circle. Nothing is forwarded outside CareCircle and there are no public links." />
      {c.isHelper && (
        <Card>
          <h2 className="mb-3 text-lg font-semibold">Post an update</h2>
          <ActionForm action={postUpdate} resetOnSuccess>
            <input type="hidden" name="circleId" value={circleId} />
            <TextAreaField name="body" label="Your update" maxLength={2000} hint="Practical news only, please — no medical details." />
            <SelectField name="visibility" label="Who can see it" options={[["circle", "Everyone updates are shared with"], ["coordinators", "Only coordinators and the care recipient"]]} />
            <SubmitButton>Post update</SubmitButton>
          </ActionForm>
        </Card>
      )}
      {(updates ?? []).length === 0 ? <EmptyState>No updates yet.</EmptyState> : (
        <ul className="space-y-4">
          {updates!.map((u) => {
            const mine = u.author_id === c.user.id;
            return (
              <li key={u.id}>
                <Card>
                  <p className="text-sm text-slate-700">
                    <span className="font-medium text-slate-900">{c.nameOf(u.author_id)}</span> · {formatDateTime(u.created_at)}
                    {u.edited_at && " · edited"} {u.visibility === "coordinators" && <Badge>Coordinators only</Badge>}
                  </p>
                  {u.deleted_at ? <p className="mt-1 italic text-slate-600">This update was deleted by its author.</p> : <p className="mt-1 whitespace-pre-wrap">{u.body}</p>}
                  {mine && !u.deleted_at && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <details>
                        <summary className="cursor-pointer text-sm underline">Correct this update</summary>
                        <ActionForm action={editUpdate}>
                          <input type="hidden" name="circleId" value={circleId} />
                          <input type="hidden" name="updateId" value={u.id} />
                          <TextAreaField name="body" label="Corrected update" defaultValue={u.body} maxLength={2000} />
                          <SubmitButton>Save correction</SubmitButton>
                        </ActionForm>
                      </details>
                      <ActionButton action={deleteUpdate} fields={{ circleId, updateId: u.id }} variant="danger" confirm="Delete this update? Its text will be erased.">Delete</ActionButton>
                    </div>
                  )}
                  <ul className="mt-3 space-y-2 border-l-2 border-slate-300 pl-3">
                    {(comments ?? []).filter((cm) => cm.update_id === u.id).map((cm) => (
                      <li key={cm.id} className="text-sm">
                        <span className="font-medium">{c.nameOf(cm.author_id)}</span>: {cm.deleted_at ? <em>deleted</em> : cm.body}
                        {cm.author_id === c.user.id && !cm.deleted_at && <> <ActionButton action={deleteComment} fields={{ circleId, commentId: cm.id }}>Delete</ActionButton></>}
                      </li>
                    ))}
                  </ul>
                  {c.isHelper && !u.deleted_at && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm underline">Reply</summary>
                      <ActionForm action={postComment} resetOnSuccess>
                        <input type="hidden" name="circleId" value={circleId} />
                        <input type="hidden" name="updateId" value={u.id} />
                        <TextAreaField name="body" label="Your reply" rows={2} maxLength={1000} />
                        <SubmitButton>Reply</SubmitButton>
                      </ActionForm>
                    </details>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
