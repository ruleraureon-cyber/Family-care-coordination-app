"use client";

import { createContext, useActionState, useContext, useId, useState, useTransition, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import type { ActionResult } from "@/lib/action";
import { needsSafetySignposting, findClinicalContent } from "@/lib/safety";
import { buttonClass } from "./ui";

const ErrorsContext = createContext<Record<string, string>>({});
const PendingContext = createContext<boolean | null>(null);

type Action = (prev: ActionResult, formData: FormData) => Promise<ActionResult>;

/**
 * Form bound to a server action. Success is only shown after the server confirms it.
 * Errors are announced to screen readers.
 */
export function ActionForm({
  action, children, className = "space-y-4", resetOnSuccess = false, renderSuccess,
}: {
  action: Action; children: ReactNode; className?: string; resetOnSuccess?: boolean;
  renderSuccess?: (r: ActionResult) => ReactNode;
}) {
  const [state, formAction] = useActionState(action, { ok: false } as ActionResult);
  const [pending, startTransition] = useTransition();
  const [formKey, setFormKey] = useState(0);
  const [lastState, setLastState] = useState(state);
  if (state !== lastState) {
    setLastState(state);
    if (state.ok && resetOnSuccess) setFormKey((k) => k + 1);
  }
  return (
    <ErrorsContext.Provider value={state.errors ?? {}}>
     <PendingContext.Provider value={pending}>
      {/* Submitted via onSubmit so React does not clear what the user typed when there is an error.
          The action attribute keeps the form working before JavaScript loads. */}
      <form key={formKey} action={formAction} className={className} noValidate
        onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => formAction(fd)); }}>
        {children}
        <div aria-live="polite" role="status">
          {state.ok && (renderSuccess ? renderSuccess(state) : state.message && (
            <p className="rounded-md border-l-4 border-emerald-700 bg-emerald-50 p-3 text-emerald-950">{state.message}</p>
          ))}
          {!state.ok && state.message && (
            <p className="rounded-md border-l-4 border-red-700 bg-red-50 p-3 text-red-950" role="alert">{state.message}</p>
          )}
        </div>
      </form>
     </PendingContext.Provider>
    </ErrorsContext.Provider>
  );
}

export function SubmitButton({ children, variant = "primary", pendingText = "Saving…" }: { children: ReactNode; variant?: "primary" | "secondary" | "danger"; pendingText?: string }) {
  const status = useFormStatus();
  const ctxPending = useContext(PendingContext);
  const pending = ctxPending ?? status.pending;
  return (
    <button type="submit" className={buttonClass[variant]} disabled={pending} aria-disabled={pending}>
      {pending ? pendingText : children}
    </button>
  );
}

function useFieldIds(name: string) {
  const id = useId();
  const errors = useContext(ErrorsContext);
  return { id: `${name}-${id}`, error: errors[name], errId: `${name}-${id}-err`, hintId: `${name}-${id}-hint` };
}

const inputClass = "mt-1 block w-full rounded-md border border-slate-500 bg-white px-3 py-2 text-base text-slate-900 aria-[invalid=true]:border-red-700";

function Shell({ label, hint, error, id, errId, hintId, children, optional }: { label: string; hint?: ReactNode; error?: string; id: string; errId: string; hintId: string; children: ReactNode; optional?: boolean }) {
  return (
    <div>
      <label htmlFor={id} className="block font-medium text-slate-900">
        {label} {optional && <span className="font-normal text-slate-600">(optional)</span>}
      </label>
      {hint && <p id={hintId} className="text-sm text-slate-700">{hint}</p>}
      {children}
      {error && <p id={errId} className="mt-1 text-sm font-medium text-red-800">Error: {error}</p>}
    </div>
  );
}

type InputProps = { name: string; label: string; hint?: ReactNode; optional?: boolean } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name">;

export function TextField({ name, label, hint, optional, ...rest }: InputProps) {
  const f = useFieldIds(name);
  return (
    <Shell label={label} hint={hint} optional={optional} {...f}>
      <input id={f.id} name={name} className={inputClass} aria-invalid={!!f.error}
        aria-describedby={[hint ? f.hintId : null, f.error ? f.errId : null].filter(Boolean).join(" ") || undefined}
        required={!optional} {...rest} />
    </Shell>
  );
}

export function SelectField({ name, label, hint, options, defaultValue, optional }: { name: string; label: string; hint?: ReactNode; options: [string, string][]; defaultValue?: string; optional?: boolean }) {
  const f = useFieldIds(name);
  return (
    <Shell label={label} hint={hint} optional={optional} {...f}>
      <select id={f.id} name={name} defaultValue={defaultValue} className={inputClass} aria-invalid={!!f.error}
        aria-describedby={[hint ? f.hintId : null, f.error ? f.errId : null].filter(Boolean).join(" ") || undefined}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </Shell>
  );
}

/**
 * Text area with deterministic (non-AI) prompts: a reminder not to add medical details,
 * and safety signposting if words suggesting danger or abuse appear. Nothing is blocked or reported.
 */
export function TextAreaField({ name, label, hint, optional, defaultValue, rows = 4, maxLength, clinicalReminder = true, safetySignposting = true }: { name: string; label: string; hint?: ReactNode; optional?: boolean; defaultValue?: string; rows?: number; maxLength?: number; clinicalReminder?: boolean; safetySignposting?: boolean }) {
  const f = useFieldIds(name);
  const [value, setValue] = useState(defaultValue ?? "");
  const showSafety = safetySignposting && needsSafetySignposting(value);
  const showClinical = clinicalReminder && findClinicalContent(value);
  return (
    <Shell label={label} hint={hint} optional={optional} {...f}>
      <textarea id={f.id} name={name} rows={rows} maxLength={maxLength} value={value} onChange={(e) => setValue(e.target.value)}
        className={inputClass} aria-invalid={!!f.error}
        aria-describedby={[hint ? f.hintId : null, f.error ? f.errId : null].filter(Boolean).join(" ") || undefined} />
      <div aria-live="polite">
        {showClinical && (
          <p className="mt-2 rounded-md border-l-4 border-amber-700 bg-amber-50 p-2 text-sm text-amber-950">
            Reminder: CareCircle is for practical arrangements. Please don&apos;t add diagnoses, medication or other medical details here.
          </p>
        )}
        {showSafety && (
          <div className="mt-2 rounded-md border-l-4 border-red-700 bg-red-50 p-2 text-sm text-red-950">
            <p className="font-semibold">If anyone is in danger right now, call 999.</p>
            <p>CareCircle is not monitored and cannot send help. Nobody reads this automatically.{" "}
              <Link href="/safety" className="underline" target="_blank">See who to contact about abuse, neglect or safety worries</Link> (opens in a new tab).</p>
          </div>
        )}
      </div>
    </Shell>
  );
}

export function CheckboxField({ name, label, hint, defaultChecked, value = "on" }: { name: string; label: ReactNode; hint?: ReactNode; defaultChecked?: boolean; value?: string }) {
  const f = useFieldIds(name);
  return (
    <div>
      <div className="flex items-start gap-3">
        <input id={f.id} type="checkbox" name={name} value={value} defaultChecked={defaultChecked}
          className="mt-1 h-5 w-5 shrink-0 accent-teal-800" aria-invalid={!!f.error}
          aria-describedby={[hint ? f.hintId : null, f.error ? f.errId : null].filter(Boolean).join(" ") || undefined} />
        <label htmlFor={f.id} className="text-slate-900">{label}</label>
      </div>
      {hint && <p id={f.hintId} className="ml-8 text-sm text-slate-700">{hint}</p>}
      {f.error && <p id={f.errId} className="ml-8 mt-1 text-sm font-medium text-red-800">Error: {f.error}</p>}
    </div>
  );
}

export function CheckboxGroup({ name, legend, hint, options, defaultValues = [] }: { name: string; legend: string; hint?: string; options: [string, string][]; defaultValues?: string[] }) {
  const f = useFieldIds(name);
  return (
    <fieldset aria-describedby={f.error ? f.errId : undefined}>
      <legend className="font-medium text-slate-900">{legend}</legend>
      {hint && <p className="text-sm text-slate-700">{hint}</p>}
      <div className="mt-2 space-y-2">
        {options.map(([v, l]) => (
          <label key={v} className="flex items-center gap-3">
            <input type="checkbox" name={name} value={v} defaultChecked={defaultValues.includes(v)} className="h-5 w-5 accent-teal-800" />
            <span>{l}</span>
          </label>
        ))}
      </div>
      {f.error && <p id={f.errId} className="mt-1 text-sm font-medium text-red-800">Error: {f.error}</p>}
    </fieldset>
  );
}

export function RadioGroup({ name, legend, options, defaultValue }: { name: string; legend: string; options: [string, ReactNode][]; defaultValue?: string }) {
  const f = useFieldIds(name);
  return (
    <fieldset aria-describedby={f.error ? f.errId : undefined}>
      <legend className="font-medium text-slate-900">{legend}</legend>
      <div className="mt-2 space-y-2">
        {options.map(([v, l]) => (
          <label key={v} className="flex items-start gap-3">
            <input type="radio" name={name} value={v} defaultChecked={defaultValue === v} className="mt-1 h-5 w-5 accent-teal-800" />
            <span>{l}</span>
          </label>
        ))}
      </div>
      {f.error && <p id={f.errId} className="mt-1 text-sm font-medium text-red-800">Error: {f.error}</p>}
    </fieldset>
  );
}

/** A one-button form for simple actions (accept, revoke…), with optional confirmation. */
export function ActionButton({ action, fields, children, variant = "secondary", confirm }: { action: Action; fields: Record<string, string>; children: ReactNode; variant?: "primary" | "secondary" | "danger"; confirm?: string }) {
  const [state, formAction] = useActionState(action, { ok: false } as ActionResult);
  return (
    <form action={formAction} className="inline-block"
      onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <SubmitButton variant={variant} pendingText="Working…">{children}</SubmitButton>
      <span aria-live="polite" role="status">
        {!state.ok && state.message && <span className="ml-2 block text-sm font-medium text-red-800" role="alert">{state.message}</span>}
        {state.ok && state.message && <span className="ml-2 text-sm text-emerald-900">{state.message}</span>}
      </span>
    </form>
  );
}
