import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Alert, Card, PageHeader } from "@/components/ui";
import { ActionForm, SelectField, SubmitButton, TextAreaField } from "@/components/form";
import { createSupportCase } from "@/app/actions/account";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Get help" };

export default async function Support() {
  const { supabase } = await requireUser("/support");
  const { data: cases } = await supabase.from("support_cases").select("*").order("created_at", { ascending: false });
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Get help" intro="Contact the CareCircle team about your account, access, privacy, or anything that isn't working." />
      <Alert tone="danger" title="Not for emergencies">We are a small team, not an emergency service, and messages are read during working hours. If anyone is in danger, call 999. For other safety worries see <Link href="/safety" className="underline">who to contact</Link>.</Alert>
      <Card>
        <ActionForm action={createSupportCase} resetOnSuccess>
          <SelectField name="category" label="What is it about?" options={[["account", "My account or signing in"], ["access", "Who can see or do what"], ["privacy", "Privacy or my data"], ["safety_signposting", "I'm worried about safety or being pressured"], ["other", "Something else"]]} />
          <TextAreaField name="message" label="Your message" maxLength={1000} hint="Please don't include medical details, passwords or codes." />
          <SubmitButton pendingText="Sending…">Send</SubmitButton>
        </ActionForm>
      </Card>
      {(cases ?? []).length > 0 && (
        <Card>
          <h2 className="mb-2 text-lg font-semibold">Your requests</h2>
          <ul className="space-y-2">
            {cases!.map((s) => <li key={s.id} className="text-sm">{formatDateTime(s.created_at)} — {s.status.replace("_", " ")} — {s.message.slice(0, 80)}</li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}
