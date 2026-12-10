import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Alert, Card, DefinitionList, PageHeader } from "@/components/ui";
import { ActionForm, SelectField, SubmitButton } from "@/components/form";
import { setSupportStatus } from "@/app/actions/account";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Service health" };

export default async function Admin() {
  const { supabase } = await requireUser("/admin");
  const { data: health, error } = await supabase.rpc("admin_service_health");
  if (error) notFound();
  const { data: cases } = await supabase.rpc("admin_list_support_cases");
  const h = health as Record<string, string | number | boolean>;
  return (
    <div className="space-y-6">
      <PageHeader title="Service health" intro="Aggregate figures only. Administrators have no routine access to circle content." />
      <Alert tone="info">Break-glass access to circle content is not available in the app. It follows the documented procedure in docs/INCIDENT_RESPONSE.md and is logged.</Alert>
      <Card>
        <DefinitionList items={Object.entries(h).map(([k, v]) => [k.replaceAll("_", " "), String(v)])} />
      </Card>
      <Card>
        <h2 className="mb-3 text-lg font-semibold">Support requests</h2>
        <ul className="space-y-4">
          {((cases ?? []) as { id: string; category: string; message: string; status: string; created_at: string }[]).map((s) => (
            <li key={s.id} className="border-b border-slate-200 pb-3">
              <p className="text-sm text-slate-700">{formatDateTime(s.created_at)} · {s.category}{s.category === "safety_signposting" ? " — follow the safeguarding signposting protocol" : ""}</p>
              <p className="whitespace-pre-wrap">{s.message}</p>
              <ActionForm action={setSupportStatus} className="mt-2 flex flex-wrap items-end gap-2">
                <input type="hidden" name="caseId" value={s.id} />
                <SelectField name="status" label="Status" defaultValue={s.status} options={[["open", "Open"], ["in_progress", "In progress"], ["closed", "Closed"]]} />
                <SubmitButton variant="secondary">Update</SubmitButton>
              </ActionForm>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
