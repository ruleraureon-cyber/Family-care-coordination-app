"use client";
import { ActionForm, SelectField, SubmitButton, TextField } from "./form";
import { CopyField } from "./copy-field";
import type { ActionResult } from "@/lib/action";

export function InviteForm({ action, circleId, roleOptions }: { action: (p: ActionResult, f: FormData) => Promise<ActionResult>; circleId: string; roleOptions: [string, string][] }) {
  return (
    <ActionForm action={action} resetOnSuccess renderSuccess={(r) => (
      <div className="space-y-2 rounded-md border-l-4 border-emerald-700 bg-emerald-50 p-3 text-emerald-950">
        <p className="font-semibold">{r.message}</p>
        <p>Email sending is <strong>not connected</strong> in this version. Copy this private link and send it to {r.data?.email} yourself (for example by text or email). It works only for that email address, once, and expires in {r.data?.days} days.</p>
        <CopyField label="Invitation link" value={r.data?.link ?? ""} />
        <p className="text-sm">This link is shown only once. If it is lost, withdraw the invitation and create a new one.</p>
      </div>
    )}>
      <input type="hidden" name="circleId" value={circleId} />
      <TextField name="email" label="Their email address" type="email" autoComplete="off" hint="They must sign in with this exact email to accept." />
      <SelectField name="role" label="Role" options={roleOptions} defaultValue="member" hint="Start with the least access someone needs. You can change it later." />
      <SelectField name="validDays" label="Invitation expires after" defaultValue="7" options={[["1", "1 day"], ["3", "3 days"], ["7", "7 days"], ["14", "14 days"]]} />
      <SubmitButton pendingText="Creating…">Create invitation</SubmitButton>
    </ActionForm>
  );
}
