import { ActionForm, SubmitButton, TextField } from "@/components/form";
import { requestPasswordReset } from "@/app/actions/auth";

export const metadata = { title: "Reset password" };

export default function Forgot() {
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">Reset your password</h1>
      <ActionForm action={requestPasswordReset}>
        <TextField name="email" label="Email" type="email" autoComplete="email" />
        <SubmitButton pendingText="Sending…">Send reset link</SubmitButton>
      </ActionForm>
    </div>
  );
}
