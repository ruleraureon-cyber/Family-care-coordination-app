import { ActionForm, SubmitButton, TextField } from "@/components/form";
import { updatePassword } from "@/app/actions/auth";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Choose a new password" };

export default async function UpdatePassword() {
  await requireUser("/auth/update-password");
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">Choose a new password</h1>
      <ActionForm action={updatePassword}>
        <TextField name="password" label="New password" type="password" autoComplete="new-password" hint="At least 10 characters." />
        <SubmitButton>Save password</SubmitButton>
      </ActionForm>
    </div>
  );
}
