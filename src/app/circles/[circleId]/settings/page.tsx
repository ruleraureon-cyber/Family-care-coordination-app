import Link from "next/link";
import { getCircle } from "@/lib/circle";
import { Alert, Card, PageHeader, buttonClass } from "@/components/ui";
import { ActionForm, SubmitButton, TextField } from "@/components/form";
import { deleteCircle, leaveCircle, renameCircle } from "@/app/actions/circle";

export default async function Settings({ params }: { params: Promise<{ circleId: string }> }) {
  const { circleId } = await params;
  const c = await getCircle(circleId);
  const othersPresent = c.members.length > 1;
  const canDelete = c.isOwner || c.role === "recipient";

  return (
    <div className="space-y-6">
      <PageHeader title="Leave or change this circle" />

      <Card>
        <h2 className="mb-2 text-lg font-semibold">Leave this circle</h2>
        <p className="mb-3 text-slate-800">You can leave at any time and don&apos;t have to give a reason. You will lose access straight away, and any open tasks you accepted will be released so nobody thinks they are covered.</p>
        {c.isOwner && othersPresent ? (
          <Alert tone="info">As the owner, please <Link href={`/circles/${circleId}/members`} className="underline">make someone else the owner</Link> first, or delete the circle.</Alert>
        ) : (
          <ActionForm action={leaveCircle}>
            <input type="hidden" name="circleId" value={circleId} />
            {!othersPresent && <p className="text-sm text-slate-700">You are the only person in this circle, so leaving will delete it.</p>}
            <SubmitButton variant="danger" pendingText="Leaving…">Leave circle</SubmitButton>
          </ActionForm>
        )}
        <p className="mt-3 text-sm text-slate-700">If you feel pressured or unsafe, see <Link href="/safety" className="underline">safety and support</Link>.</p>
      </Card>

      {canDelete && (
        <Card>
          <h2 className="mb-2 text-lg font-semibold">Download everything</h2>
          <p className="mb-3 text-slate-800">A complete copy of this circle (tasks, appointments, updates, contacts, information, permissions and history) as a JSON file. This download is recorded in the history.</p>
          <a href={`/circles/${circleId}/export`} className={buttonClass.secondary} download>Download circle data</a>
        </Card>
      )}

      {canDelete && (
        <Card>
          <h2 className="mb-2 text-lg font-semibold">Rename</h2>
          <ActionForm action={renameCircle}>
            <input type="hidden" name="circleId" value={circleId} />
            <TextField name="name" label="Circle name" defaultValue={c.circle.name} maxLength={80} />
            <TextField name="recipientName" label="Name of the person being supported" defaultValue={c.circle.recipient_display_name} maxLength={80} />
            <SubmitButton>Save</SubmitButton>
          </ActionForm>
        </Card>
      )}

      {canDelete && (
        <Card>
          <h2 className="mb-2 text-lg font-semibold text-red-900">Delete this circle</h2>
          <p className="mb-3 text-slate-800">Permanently deletes the circle and everything in it for everyone. This cannot be undone. Consider downloading a copy first.</p>
          <ActionForm action={deleteCircle}>
            <input type="hidden" name="circleId" value={circleId} />
            <TextField name="confirmName" label={`Type the circle name (${c.circle.name}) to confirm`} autoComplete="off" />
            <SubmitButton variant="danger" pendingText="Deleting…">Delete circle permanently</SubmitButton>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
