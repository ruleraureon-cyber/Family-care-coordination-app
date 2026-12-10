import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { ActionForm, CheckboxField, RadioGroup, SubmitButton, TextField } from "@/components/form";
import { Alert, Card, PageHeader } from "@/components/ui";
import { createCircle } from "@/app/actions/circle";

export const metadata: Metadata = { title: "Start a circle" };

export default async function NewCircle() {
  await requireUser("/circles/new");
  return (
    <div className="max-w-2xl">
      <PageHeader title="Start a circle" intro="This takes about two minutes. Next you'll record what the person being supported has agreed to share." />
      <ActionForm action={createCircle} className="space-y-6">
        <Card>
          <h2 className="mb-2 text-lg font-semibold">Step 1: What CareCircle is for</h2>
          <ul className="mb-3 list-disc space-y-1 pl-5 text-slate-800">
            <li>Organising <strong>practical, non-medical</strong> help: shopping, lifts, household jobs, appointment logistics.</li>
            <li>It is <strong>not</strong> a medical record, a care service, or an emergency or monitoring service. Nobody watches it and it cannot send help.</li>
            <li>Please don&apos;t add diagnoses, medication, codes, passwords or bank details.</li>
          </ul>
          <CheckboxField name="scopeAcknowledged" label="I understand CareCircle is for practical coordination only, is not monitored, and cannot be used to get help in an emergency." />
        </Card>

        <Card>
          <h2 className="mb-2 text-lg font-semibold">Step 2: Who is the circle for?</h2>
          <RadioGroup name="setupFor" legend="I am setting this up…" defaultValue="someone_else" options={[
            ["self", <span key="s"><strong>For myself.</strong> I&apos;m the person being supported, and I want to organise help from my family.</span>],
            ["someone_else", <span key="o"><strong>For another adult</strong>, such as a parent or partner.</span>],
          ]} />
          <div className="mt-3">
            <Alert tone="info" title="If you're setting this up for someone else">
              <p>They should be involved and agree to what is shared, wherever they are able to. Being a relative or next of kin does not by itself give you the right to share their information.</p>
              <p className="mt-1">If you&apos;re not sure whether they can make this decision, or who has legal authority, please speak to a professional before sharing anything — see <Link href="/safety" className="underline">capacity and legal authority</Link>. CareCircle does not make that decision.</p>
            </Alert>
          </div>
          <div className="mt-4">
            <TextField name="recipientName" label="First name or nickname of the person being supported" hint="For example 'Mum' or 'Arthur'. No surnames, dates of birth or addresses needed." />
          </div>
        </Card>

        <Card>
          <h2 className="mb-2 text-lg font-semibold">Step 3: Name the circle</h2>
          <TextField name="name" label="Circle name" hint="Only people in the circle see this. For example 'Helping Mum'." />
        </Card>

        <SubmitButton pendingText="Creating…">Create circle and continue</SubmitButton>
      </ActionForm>
    </div>
  );
}
