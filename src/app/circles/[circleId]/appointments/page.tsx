import { notFound } from "next/navigation";
import Link from "next/link";
import { daysFromNowIso } from "@/lib/clock";
import { getCircle } from "@/lib/circle";
import { Alert, Card, DefinitionList, EmptyState, PageHeader } from "@/components/ui";
import { AssignmentBadge } from "@/components/status";
import { ActionButton } from "@/components/form";
import { AppointmentForm } from "@/components/appointment-form";
import { acceptAppointment, createAppointment, declineAppointment, deleteAppointment, updateAppointment, volunteerAppointment } from "@/app/actions/circle";
import { formatDateTime } from "@/lib/format";

export default async function Appointments({ params, searchParams }: { params: Promise<{ circleId: string }>; searchParams: Promise<Record<string, string>> }) {
  const { circleId } = await params;
  const past = (await searchParams).show === "past";
  const c = await getCircle(circleId);
  if (!c.access.appointments) notFound();
  const now = daysFromNowIso(-0.125);
  const q = c.supabase.from("appointments").select("*").eq("circle_id", circleId);
  const { data: appts } = past ? await q.lt("starts_at", now).order("starts_at", { ascending: false }).limit(50) : await q.gte("starts_at", now).order("starts_at");

  return (
    <div className="space-y-6">
      <PageHeader title="Appointments and transport" intro="Who is going, how they are getting there, and what to bring." />
      <Alert tone="info">These are organisational reminders only. Keep any reminders from the hospital, GP or other provider — CareCircle does not replace them.</Alert>
      <nav aria-label="Which appointments" className="flex gap-4">
        <Link href="?" aria-current={!past ? "page" : undefined} className={!past ? "font-semibold underline" : "underline"}>Upcoming</Link>
        <Link href="?show=past" aria-current={past ? "page" : undefined} className={past ? "font-semibold underline" : "underline"}>Past</Link>
      </nav>
      {(appts ?? []).length === 0 ? <EmptyState>No {past ? "past" : "upcoming"} appointments.</EmptyState> : (
        <ul className="space-y-4">
          {appts!.map((a) => {
            const fields = { circleId, appointmentId: a.id };
            const mine = a.companion_id === c.user.id;
            return (
              <li key={a.id} id={`appt-${a.id}`}>
                <Card>
                  <h2 className="text-lg font-semibold">{a.title}</h2>
                  <div className="my-2"><AssignmentBadge status={a.companion_status} name={c.nameOf(a.companion_id)} /></div>
                  <DefinitionList items={[
                    ["When", `${formatDateTime(a.starts_at)}${a.ends_at ? ` to ${formatDateTime(a.ends_at)}` : ""}`],
                    ["Where", a.location ?? "—"],
                    ["Phone", a.official_contact_phone ? <a key="p" href={`tel:${a.official_contact_phone.replace(/\s/g, "")}`} className="underline">{a.official_contact_phone}</a> : "—"],
                    ["Transport", a.transport_needed ? `Needed${a.transport_notes ? ` — ${a.transport_notes}` : ""}` : "Not needed"],
                    ["Notes", a.organisational_notes ?? "—"],
                  ]} />
                  <div className="mt-3 flex flex-wrap gap-2">
                    {mine && a.companion_status === "pending" && <>
                      <ActionButton action={acceptAppointment} fields={fields} variant="primary">Accept</ActionButton>
                      <ActionButton action={declineAppointment} fields={fields}>Decline</ActionButton>
                    </>}
                    {mine && a.companion_status === "accepted" && <ActionButton action={declineAppointment} fields={fields}>I can no longer go</ActionButton>}
                    {!mine && c.isHelper && (a.companion_status === "unassigned" || a.companion_status === "declined") &&
                      <ActionButton action={volunteerAppointment} fields={fields} variant="primary">I&apos;ll go along</ActionButton>}
                    {c.isLead && <ActionButton action={deleteAppointment} fields={fields} variant="danger" confirm="Delete this appointment?">Delete</ActionButton>}
                  </div>
                  {c.isLead && (
                    <details className="mt-3">
                      <summary className="cursor-pointer font-medium">Edit appointment</summary>
                      <div className="mt-3"><AppointmentForm action={updateAppointment} circleId={circleId} members={c.members} appt={a} submitLabel="Save changes" /></div>
                    </details>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {c.isLead && (
        <Card>
          <h2 className="mb-3 text-lg font-semibold">Add an appointment</h2>
          <AppointmentForm action={createAppointment} circleId={circleId} members={c.members} submitLabel="Add appointment" />
        </Card>
      )}
    </div>
  );
}
