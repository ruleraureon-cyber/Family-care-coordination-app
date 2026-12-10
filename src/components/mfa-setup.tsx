"use client";
import { useActionState } from "react";
import type { ActionResult } from "@/lib/action";
import { ActionForm, SubmitButton, TextField } from "./form";
import { buttonClass } from "./ui";

export function MfaSetup({ start, confirm }: { start: (p: ActionResult) => Promise<ActionResult>; confirm: (p: ActionResult, f: FormData) => Promise<ActionResult> }) {
  const [state, startAction, pending] = useActionState(start, { ok: false } as ActionResult);
  if (!state.ok || !state.data) {
    return (
      <form action={startAction}>
        <button className={buttonClass.primary} disabled={pending}>{pending ? "Starting…" : "Set up two-step verification"}</button>
        {state.message && <p role="alert" className="mt-2 text-red-800">{state.message}</p>}
      </form>
    );
  }
  return (
    <div className="space-y-3">
      <p>Scan this code with an authenticator app (for example Google Authenticator or Microsoft Authenticator), then enter the 6-digit code it shows.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={state.data.qr} alt="QR code for your authenticator app" width={180} height={180} className="border border-slate-300 bg-white" />
      <p className="text-sm">Can&apos;t scan? Enter this key instead: <code className="break-all font-mono">{state.data.secret}</code></p>
      <ActionForm action={confirm}>
        <input type="hidden" name="factorId" value={state.data.factorId} />
        <TextField name="code" label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
        <SubmitButton>Turn on</SubmitButton>
      </ActionForm>
    </div>
  );
}
