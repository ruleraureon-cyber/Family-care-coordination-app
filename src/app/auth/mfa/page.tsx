import { ActionForm, SubmitButton, TextField } from "@/components/form";
import { verifyMfa, signOut } from "@/app/actions/auth";
import { safeNext } from "@/lib/auth";
import { buttonClass } from "@/components/ui";

export const metadata = { title: "Two-step verification" };

export default async function Mfa({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">Two-step verification</h1>
      <p>Enter the 6-digit code from your authenticator app.</p>
      <ActionForm action={verifyMfa}>
        <input type="hidden" name="next" value={next} />
        <TextField name="code" label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
        <SubmitButton pendingText="Checking…">Continue</SubmitButton>
      </ActionForm>
      <p className="text-sm text-slate-700">Lost access to your authenticator app? Contact support from the sign-in email address; we will verify your identity before removing it.</p>
      <form action={signOut}><button className={buttonClass.secondary}>Sign out</button></form>
    </div>
  );
}
