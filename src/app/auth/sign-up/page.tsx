import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, CheckboxField, SubmitButton, TextField } from "@/components/form";
import { signUp } from "@/app/actions/auth";
import { safeNext } from "@/lib/auth";
import { Alert } from "@/components/ui";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignUp({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">Create an account</h1>
      <Alert tone="info">CareCircle is for organising practical help. It is not a medical or emergency service and is not monitored.</Alert>
      <ActionForm action={signUp}>
        <input type="hidden" name="next" value={next} />
        <TextField name="displayName" label="Your name" hint="Shown to people in your circles. A first name is fine." autoComplete="given-name" />
        <TextField name="email" label="Email" type="email" autoComplete="email" />
        <TextField name="password" label="Password" type="password" autoComplete="new-password" hint="At least 10 characters." />
        <CheckboxField name="terms" label={<>I agree to the <Link href="/terms" className="underline">terms</Link> and have read the <Link href="/privacy" className="underline">privacy notice</Link>.</>} />
        <p className="text-sm text-slate-700">We will not send you marketing.</p>
        <SubmitButton pendingText="Creating account…">Create account</SubmitButton>
      </ActionForm>
      <p>Already have an account? <Link href={`/auth/sign-in?next=${encodeURIComponent(next)}`} className="underline">Sign in</Link></p>
    </div>
  );
}
