import Link from "next/link";
import { daysFromNowIso } from "@/lib/clock";
import { getCircle, CATEGORY_LABEL, ROLE_LABEL, type Category, type Role } from "@/lib/circle";
import { Alert, Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { ActionButton, ActionForm, CheckboxField, CheckboxGroup, RadioGroup, SubmitButton, TextAreaField, TextField } from "@/components/form";
import { recordPermission, revokePermission } from "@/app/actions/circle";
import { formatDate } from "@/lib/format";

const BASIS_LABEL: Record<string, string> = {
  recipient_in_app: "Agreed by the care recipient in CareCircle",
  recipient_agreed_in_person: "The care recipient told the owner they agree (recorded by the owner)",
  legal_authority_stated: "The owner stated they hold relevant legal authority (not checked by CareCircle)",
};

export default async function Consent({ params, searchParams }: { params: Promise<{ circleId: string }>; searchParams: Promise<Record<string, string>> }) {
  const { circleId } = await params;
  const welcome = (await searchParams).welcome;
  const c = await getCircle(circleId);
  await c.supabase.rpc("log_view", { p_circle: circleId, p_area: "consent" });
  const name = c.circle.recipient_display_name;
  const canGrant = c.role === "recipient" || (c.isOwner && !c.recipientJoined);
  const canRevoke = c.role === "recipient" || c.isOwner;
  const reviewDefault = daysFromNowIso(90).slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <PageHeader title="Sharing and permissions" intro={`${name} decides what is shared, with whom, and for what. Everyone in the circle can see this page.`} />
      {welcome && (
        <Alert tone="success" title="Circle created" role="status">
          {c.role === "recipient"
            ? "Next, choose what you are happy to share with the people you invite. Nothing is shared until you say so."
            : `Next, record what ${name} has agreed to share. Until you do, nobody (including you) can see or add tasks, appointments or other information.`}
        </Alert>
      )}
      <Alert tone="info" title="How sharing works">
        <ul className="list-disc space-y-1 pl-5">
          <li>{name} always sees everything in their own circle.</li>
          <li>Everyone else sees a type of information only while a permission covers it for their role.</li>
          <li>Withdrawing a permission stops access straight away. {canRevoke ? "You can do this at any time." : `${name} or the owner can do this at any time.`}</li>
          <li>Once {name} has their own account in the circle, only they can grant new permissions.</li>
        </ul>
      </Alert>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Current permissions</h2>
        {c.permissions.length === 0 ? <EmptyState>Nothing has been agreed yet, so nothing is shared.</EmptyState> : (
          <ul className="space-y-4">
            {c.permissions.map((p) => (
              <li key={p.id} className="border-b border-slate-200 pb-4">
                <p className="font-medium">{p.purpose} {p.revoked_at ? <Badge tone="bad">Withdrawn {formatDate(p.revoked_at)}</Badge> : p.review_by < today ? <Badge tone="attention">Review overdue</Badge> : <Badge tone="good">Active</Badge>}</p>
                <p className="text-sm"><strong>Information:</strong> {(p.data_categories as Category[]).map((x) => CATEGORY_LABEL[x]).join(", ")}</p>
                <p className="text-sm"><strong>Shared with:</strong> {(p.shared_with_roles as Role[]).map((r) => ROLE_LABEL[r] + "s").join(", ")}</p>
                <p className="text-sm"><strong>Basis:</strong> {BASIS_LABEL[p.basis]}</p>
                <p className="text-sm"><strong>Recorded:</strong> {formatDate(p.granted_at)} by {c.nameOf(p.granted_by)} · <strong>Review by:</strong> {formatDate(p.review_by)}</p>
                {p.notes && <p className="text-sm"><strong>Notes:</strong> {p.notes}</p>}
                {!p.revoked_at && canRevoke && (
                  <div className="mt-2"><ActionButton action={revokePermission} fields={{ circleId, permissionId: p.id }} variant="danger" confirm="Withdraw this permission? Access stops immediately.">Withdraw permission</ActionButton></div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {canGrant ? (
        <Card>
          <h2 className="mb-1 text-lg font-semibold">{c.role === "recipient" ? "Share information" : `Record what ${name} has agreed`}</h2>
          {c.role !== "recipient" && (
            <div className="mb-4">
              <Alert tone="warning" title="Before you record anything">
                <p>Talk to {name} first. Explain who will see what, and why, and that they can change their mind at any time. Only record what they have actually agreed.</p>
                <p className="mt-1">If {name} can&apos;t make this decision and you are unsure who has authority, stop and get professional advice. <Link href="/safety" className="underline">More about capacity and legal authority</Link>.</p>
                <p className="mt-1">Even better: invite {name} to join from the <Link href={`/circles/${circleId}/members`} className="underline">People</Link> page so they can control this themselves.</p>
              </Alert>
            </div>
          )}
          <ActionForm action={recordPermission} resetOnSuccess>
            <input type="hidden" name="circleId" value={circleId} />
            <TextField name="purpose" label="What is it for?" maxLength={300} hint="For example 'So the family can share out shopping and lifts'." />
            <CheckboxGroup name="categories" legend="Which information" options={Object.entries(CATEGORY_LABEL)} />
            <CheckboxGroup name="roles" legend="Shared with" hint="The people in each role. You can see who has which role on the People page."
              options={[["coordinator", "Coordinators"], ["member", "Members"], ["readonly", "Read-only helpers"]]} />
            {c.role === "recipient" ? <input type="hidden" name="basis" value="recipient_in_app" /> : (
              <RadioGroup name="basis" legend={`How did ${name} agree?`} defaultValue="recipient_agreed_in_person" options={[
                ["recipient_agreed_in_person", `${name} told me they agree to this sharing`],
                ["legal_authority_stated", "I hold a registered Lasting Power of Attorney for health and welfare, or am a court-appointed deputy, and this sharing is in their best interests"],
              ]} />
            )}
            <TextField name="reviewBy" label="Check again by" type="date" defaultValue={reviewDefault} min={today} hint="Within 12 months. You'll be reminded to check they still agree." />
            <TextAreaField name="notes" label="Notes" optional rows={2} maxLength={500} clinicalReminder safetySignposting />
            {c.role !== "recipient" && (
              <CheckboxField name="attested" label={`I confirm the statement above is true, and I understand CareCircle does not check legal authority or make decisions about ${name}'s capacity.`} />
            )}
            {c.role === "recipient" && <input type="hidden" name="attested" value="on" />}
            <SubmitButton>Record permission</SubmitButton>
          </ActionForm>
        </Card>
      ) : (
        <p className="text-slate-700">{c.recipientJoined ? `Only ${name} can grant new permissions.` : "Only the owner can record permissions until the care recipient joins."}</p>
      )}
    </div>
  );
}
