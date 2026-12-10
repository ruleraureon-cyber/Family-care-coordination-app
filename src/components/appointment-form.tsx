import { ActionForm, CheckboxField, SelectField, SubmitButton, TextAreaField, TextField } from "./form";
import type { ActionResult } from "@/lib/action";
import type { Member } from "@/lib/circle";
import { isoToLocalInput } from "@/lib/format";

type Appt = { id: string; title: string; starts_at: string; ends_at: string | null; location: string | null; official_contact_phone: string | null; transport_needed: boolean; transport_notes: string | null; companion_id: string | null; organisational_notes: string | null; visibility: string };

export function AppointmentForm({ action, circleId, members, appt, submitLabel }: { action: (p: ActionResult, f: FormData) => Promise<ActionResult>; circleId: string; members: Member[]; appt?: Appt; submitLabel: string }) {
  const helpers = members.filter((m) => m.role !== "readonly");
  return (
    <ActionForm action={action} resetOnSuccess={!appt}>
      <input type="hidden" name="circleId" value={circleId} />
      {appt && <input type="hidden" name="appointmentId" value={appt.id} />}
      <TextField name="title" label="What is it?" defaultValue={appt?.title} maxLength={120} hint="Keep it general, for example 'Hospital appointment' or 'Optician'. No diagnosis or medical details." />
      <TextField name="startsAt" label="Starts" type="datetime-local" defaultValue={isoToLocalInput(appt?.starts_at)} hint="UK time." />
      <TextField name="endsAt" label="Ends" optional type="datetime-local" defaultValue={isoToLocalInput(appt?.ends_at)} />
      <TextField name="location" label="Where" optional defaultValue={appt?.location ?? ""} maxLength={200} />
      <TextField name="officialContactPhone" label="Phone number for the appointment" optional type="tel" defaultValue={appt?.official_contact_phone ?? ""}
        hint="Copy it from the official letter or website. CareCircle doesn't look up numbers." />
      <CheckboxField name="transportNeeded" label="Transport is needed" defaultChecked={appt?.transport_needed} />
      <TextAreaField name="transportNotes" label="Transport notes" optional rows={2} maxLength={300} defaultValue={appt?.transport_notes ?? ""} hint="For example 'Needs a car with easy access; parking at the back'." />
      <SelectField name="companionId" label="Ask someone to go along" optional defaultValue={appt?.companion_id ?? ""}
        options={[["", "Nobody yet"], ...helpers.map((m) => [m.user_id, m.display_name] as [string, string])]}
        hint="They need to accept before it counts as covered." />
      <TextAreaField name="organisationalNotes" label="Practical notes" optional rows={2} maxLength={500} defaultValue={appt?.organisational_notes ?? ""}
        hint="Organisational only, for example 'Bring the appointment letter'." />
      <SelectField name="visibility" label="Who can see this" defaultValue={appt?.visibility ?? "circle"}
        options={[["circle", "Everyone this information is shared with"], ["coordinators", "Only coordinators and the care recipient (plus the person asked)"]]} />
      <SubmitButton>{submitLabel}</SubmitButton>
    </ActionForm>
  );
}
