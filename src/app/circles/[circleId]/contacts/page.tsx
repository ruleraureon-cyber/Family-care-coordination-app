import { notFound } from "next/navigation";
import { getCircle } from "@/lib/circle";
import { Alert, Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { ActionButton, ActionForm, CheckboxField, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/form";
import { deleteContact, saveContact } from "@/app/actions/circle";

type Contact = { id: string; name: string; relationship: string | null; phone: string | null; email: string | null; notes: string | null; is_emergency_contact: boolean; visibility: string };

function ContactForm({ circleId, contact }: { circleId: string; contact?: Contact }) {
  return (
    <ActionForm action={saveContact} resetOnSuccess={!contact}>
      <input type="hidden" name="circleId" value={circleId} />
      {contact && <input type="hidden" name="contactId" value={contact.id} />}
      <TextField name="name" label="Name" defaultValue={contact?.name} maxLength={120} />
      <TextField name="relationship" label="Who they are" optional defaultValue={contact?.relationship ?? ""} hint="For example 'Neighbour', 'GP surgery reception', 'Daughter'." maxLength={120} />
      <TextField name="phone" label="Phone" optional type="tel" defaultValue={contact?.phone ?? ""} />
      <TextField name="email" label="Email" optional type="email" defaultValue={contact?.email ?? ""} />
      <TextAreaField name="notes" label="Notes" optional rows={2} maxLength={300} defaultValue={contact?.notes ?? ""} />
      <CheckboxField name="isEmergencyContact" label="Family emergency contact" defaultChecked={contact?.is_emergency_contact} hint="For your family's reference only. CareCircle never contacts anyone automatically." />
      <SelectField name="visibility" label="Who can see this contact" defaultValue={contact?.visibility ?? "circle"} options={[["circle", "Everyone contacts are shared with"], ["coordinators", "Only coordinators and the care recipient"]]} />
      <SubmitButton>{contact ? "Save contact" : "Add contact"}</SubmitButton>
    </ActionForm>
  );
}

export default async function Contacts({ params }: { params: Promise<{ circleId: string }> }) {
  const { circleId } = await params;
  const c = await getCircle(circleId);
  if (!c.access.contacts) notFound();
  await c.supabase.rpc("log_view", { p_circle: circleId, p_area: "contacts" });
  const { data: contacts } = await c.supabase.from("contacts").select("*").eq("circle_id", circleId).order("is_emergency_contact", { ascending: false }).order("name");

  return (
    <div className="space-y-6">
      <PageHeader title="Important contacts" intro="Numbers the family may need. Entered by the family — please check them against official sources." />
      <Alert tone="danger" title="Emergency contacts are not monitored">CareCircle will never call or message these people for you. In an emergency, call 999.</Alert>
      {(contacts ?? []).length === 0 ? <EmptyState>No contacts yet.</EmptyState> : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {contacts!.map((ct) => (
            <li key={ct.id}>
              <Card>
                <h2 className="font-semibold">{ct.name} {ct.is_emergency_contact && <Badge tone="attention">Emergency contact</Badge>}</h2>
                {ct.relationship && <p className="text-slate-700">{ct.relationship}</p>}
                {ct.phone && <p><a href={`tel:${ct.phone.replace(/\s/g, "")}`} className="underline">{ct.phone}</a></p>}
                {ct.email && <p><a href={`mailto:${ct.email}`} className="underline">{ct.email}</a></p>}
                {ct.notes && <p className="text-sm">{ct.notes}</p>}
                {ct.visibility === "coordinators" && <p className="text-sm text-slate-700">Visible to coordinators only</p>}
                {c.isLead && (
                  <div className="mt-3 space-y-2">
                    <details><summary className="cursor-pointer text-sm underline">Edit</summary><ContactForm circleId={circleId} contact={ct} /></details>
                    <ActionButton action={deleteContact} fields={{ circleId, contactId: ct.id }} variant="danger" confirm="Delete this contact?">Delete</ActionButton>
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {c.isLead && <Card><h2 className="mb-3 text-lg font-semibold">Add a contact</h2><ContactForm circleId={circleId} /></Card>}
    </div>
  );
}
