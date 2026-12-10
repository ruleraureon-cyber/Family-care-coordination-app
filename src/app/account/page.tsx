import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { Alert, Card, PageHeader, buttonClass } from "@/components/ui";
import { ActionButton, ActionForm, CheckboxField, SubmitButton, TextField } from "@/components/form";
import { MfaSetup } from "@/components/mfa-setup";
import { confirmMfaEnrollment, deleteAccount, removeMfa, startMfaEnrollment, updateNotificationPrefs, updateProfile } from "@/app/actions/account";
import { signOut } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Account" };

export default async function Account() {
  const { supabase, user } = await requireUser("/account");
  const [{ data: profile }, { data: prefs }, { data: factors }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).single(),
    supabase.from("notification_prefs").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.auth.mfa.listFactors(),
  ]);
  const verified = (factors?.totp ?? []).filter((f) => f.status === "verified");

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Your account" intro={`Signed in as ${user.email}`}>
        <form action={signOut}><button className={buttonClass.secondary}>Sign out</button></form>
      </PageHeader>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Your name</h2>
        <ActionForm action={updateProfile}>
          <TextField name="displayName" label="Name shown to your circles" defaultValue={profile?.display_name} maxLength={80} />
          <SubmitButton>Save name</SubmitButton>
        </ActionForm>
      </Card>

      <Card id="notifications">
        <h2 className="mb-1 text-lg font-semibold">Notifications</h2>
        <p className="mb-3 text-slate-700">Notifications appear in CareCircle only. Email and phone notifications are <strong>not connected</strong> in this version. Notification text never includes task, appointment or update details.</p>
        <ActionForm action={updateNotificationPrefs}>
          <CheckboxField name="discreet" defaultChecked={prefs?.discreet ?? true} label="Discreet mode (recommended)" hint="Notifications just say 'You have something new to look at', without naming the circle." />
          <CheckboxField name="notifyTaskRequests" defaultChecked={prefs?.notify_task_requests ?? true} label="When I'm asked to help with a task or appointment" />
          <CheckboxField name="notifyUpdates" defaultChecked={prefs?.notify_updates ?? true} label="New family updates" />
          <CheckboxField name="notifyCircleChanges" defaultChecked={prefs?.notify_circle_changes ?? true} label="Changes to people, sharing, and tasks that need someone" />
          <SubmitButton>Save notification settings</SubmitButton>
        </ActionForm>
      </Card>

      <Card id="mfa">
        <h2 className="mb-1 text-lg font-semibold">Two-step verification</h2>
        <p className="mb-3 text-slate-700">Strongly recommended for coordinators and care recipients, who can manage people and sharing.</p>
        {verified.length > 0 ? (
          <div className="space-y-2">
            <Alert tone="success" title="On">You&apos;ll be asked for a code from your authenticator app when you sign in.</Alert>
            {verified.map((f) => <ActionButton key={f.id} action={removeMfa} fields={{ factorId: f.id }} confirm="Turn off two-step verification?">Turn off</ActionButton>)}
          </div>
        ) : <MfaSetup start={startMfaEnrollment} confirm={confirmMfaEnrollment} />}
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-semibold">Your data</h2>
        <p className="mb-3 text-slate-700">Download a copy of the personal data CareCircle holds about your account, as a JSON file.</p>
        <a href="/account/export" className={buttonClass.secondary} download>Download my data</a>
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-semibold text-red-900">Delete your account</h2>
        <p className="mb-3 text-slate-800">This removes your account, takes you out of every circle, and erases updates and comments you wrote. Tasks you accepted are released. If you own a circle that other people use, hand it over or delete it first. This cannot be undone.</p>
        <ActionForm action={deleteAccount}>
          <TextField name="password" label="Your password" type="password" autoComplete="current-password" />
          <TextField name="confirm" label="Type DELETE to confirm" autoComplete="off" />
          <SubmitButton variant="danger" pendingText="Deleting…">Delete my account</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
