import { notFound } from "next/navigation";
import { getCircle } from "@/lib/circle";
import { Alert, Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { ActionButton, ActionForm, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/form";
import { deleteInfo, saveInfo, toggleInfoDone } from "@/app/actions/circle";

const KINDS: [string, string][] = [["preferred_contact", "How they prefer to be contacted"], ["access_note", "Getting in (general arrangements only)"], ["document_reference", "Where a document is kept"], ["other", "Other practical information"]];
const kindName = Object.fromEntries(KINDS);

type Info = { id: string; kind: string; label: string; body: string | null; is_done: boolean; visibility: string };

function InfoForm({ circleId, item }: { circleId: string; item?: Info }) {
  return (
    <ActionForm action={saveInfo} resetOnSuccess={!item}>
      <input type="hidden" name="circleId" value={circleId} />
      {item && <input type="hidden" name="infoId" value={item.id} />}
      <SelectField name="kind" label="Type" defaultValue={item?.kind ?? "document_reference"} options={KINDS} />
      <TextField name="label" label="Label" defaultValue={item?.label} maxLength={120} hint="For example 'Home insurance policy' or 'Prefers a phone call after 10am'." />
      <TextAreaField name="body" label="Details" optional rows={2} maxLength={500} defaultValue={item?.body ?? ""}
        hint="Say where something is kept, not what it says. Never enter door codes, key-safe codes, alarm codes, passwords or bank details — CareCircle will refuse them." />
      <SelectField name="visibility" label="Who can see this" defaultValue={item?.visibility ?? "coordinators"} options={[["coordinators", "Only coordinators and the care recipient"], ["circle", "Everyone this information is shared with"]]} />
      <SubmitButton>{item ? "Save" : "Add"}</SubmitButton>
    </ActionForm>
  );
}

export default async function Info({ params }: { params: Promise<{ circleId: string }> }) {
  const { circleId } = await params;
  const c = await getCircle(circleId);
  if (!c.access.important_info) notFound();
  await c.supabase.rpc("log_view", { p_circle: circleId, p_area: "important_info" });
  const { data: items } = await c.supabase.from("important_info").select("*").eq("circle_id", circleId).order("kind").order("label");
  const docs = (items ?? []).filter((i) => i.kind === "document_reference");
  const other = (items ?? []).filter((i) => i.kind !== "document_reference");

  return (
    <div className="space-y-6">
      <PageHeader title="Important information" intro="Practical information and a checklist of where important documents are kept. No documents are uploaded." />
      <Alert tone="warning" title="Keep it minimal">Don&apos;t store codes, passwords, bank details or medical records here. If a key safe is needed, share the code privately in person or by phone.</Alert>
      <Card>
        <h2 className="mb-3 text-lg font-semibold">Document checklist</h2>
        {docs.length === 0 ? <EmptyState>No documents listed yet.</EmptyState> : (
          <ul className="space-y-3">
            {docs.map((d) => (
              <li key={d.id} className="border-b border-slate-200 pb-3">
                <p className="font-medium">{d.label} <Badge tone={d.is_done ? "good" : "attention"}>{d.is_done ? "Located" : "Not yet located"}</Badge></p>
                {d.body && <p className="text-sm">{d.body}</p>}
                {c.isLead && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <ActionButton action={toggleInfoDone} fields={{ circleId, infoId: d.id, done: String(!d.is_done) }}>{d.is_done ? "Mark not located" : "Mark located"}</ActionButton>
                    <ActionButton action={deleteInfo} fields={{ circleId, infoId: d.id }} variant="danger" confirm="Delete this item?">Delete</ActionButton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <h2 className="mb-3 text-lg font-semibold">Practical information</h2>
        {other.length === 0 ? <EmptyState>Nothing added yet.</EmptyState> : (
          <ul className="space-y-3">
            {other.map((i) => (
              <li key={i.id} className="border-b border-slate-200 pb-3">
                <p className="text-sm text-slate-700">{kindName[i.kind]}</p>
                <p className="font-medium">{i.label}</p>
                {i.body && <p className="text-sm">{i.body}</p>}
                {c.isLead && (
                  <div className="mt-2 space-y-2">
                    <details><summary className="cursor-pointer text-sm underline">Edit</summary><InfoForm circleId={circleId} item={i} /></details>
                    <ActionButton action={deleteInfo} fields={{ circleId, infoId: i.id }} variant="danger" confirm="Delete this item?">Delete</ActionButton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {c.isLead && <Card><h2 className="mb-3 text-lg font-semibold">Add information</h2><InfoForm circleId={circleId} /></Card>}
    </div>
  );
}
