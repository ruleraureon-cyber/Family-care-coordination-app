import Link from "next/link";
import { notFound } from "next/navigation";
import { getCircle } from "@/lib/circle";
import { Card, PageHeader } from "@/components/ui";
import { AssignmentBadge } from "@/components/status";
import { ActionButton, ActionForm, SelectField, SubmitButton, TextField } from "@/components/form";
import { setAvailability, clearAvailability } from "@/app/actions/circle";
import { findConflicts, groupByDay, shiftWeek, weekDays, type RotaItem } from "@/lib/rota";
import { londonDay } from "@/lib/format";

const dayLabel = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"));
const timeLabel = (iso: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }).format(new Date(iso));

export default async function Rota({ params, searchParams }: { params: Promise<{ circleId: string }>; searchParams: Promise<Record<string, string>> }) {
  const { circleId } = await params;
  const sp = await searchParams;
  const c = await getCircle(circleId);
  if (!c.access.tasks) notFound();
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(sp.week ?? "") ? sp.week : londonDay(new Date());
  const days = weekDays(anchor);
  const from = new Date(days[0] + "T00:00:00Z").getTime() - 864e5;
  const to = new Date(days[6] + "T00:00:00Z").getTime() + 2 * 864e5;

  const [{ data: tasks }, appts, { data: avail }] = await Promise.all([
    c.supabase.from("tasks").select("id, title, due_at, assignee_id, assignment_status").eq("circle_id", circleId).eq("status", "open")
      .gte("due_at", new Date(from).toISOString()).lt("due_at", new Date(to).toISOString()),
    c.access.appointments
      ? c.supabase.from("appointments").select("id, title, starts_at, companion_id, companion_status").eq("circle_id", circleId)
          .gte("starts_at", new Date(from).toISOString()).lt("starts_at", new Date(to).toISOString())
      : Promise.resolve({ data: [] as { id: string; title: string; starts_at: string; companion_id: string | null; companion_status: string }[] }),
    c.supabase.from("availability").select("*").eq("circle_id", circleId).gte("day", days[0]).lte("day", days[6]),
  ]);

  const items: RotaItem[] = [
    ...(tasks ?? []).map((t) => ({ id: t.id, kind: "task" as const, title: t.title, at: t.due_at, personId: t.assignee_id, status: t.assignment_status })),
    ...(appts.data ?? []).map((a) => ({ id: a.id, kind: "appointment" as const, title: a.title, at: a.starts_at, personId: a.companion_id, status: a.companion_status as RotaItem["status"] })),
  ];
  const byDay = groupByDay(items, days);
  const conflicts = new Map(findConflicts(items, avail ?? []).map((x) => [x.itemId, x.reason]));

  return (
    <div>
      <PageHeader title="Weekly rota" intro="Tasks and appointments by day, with who has said they are available. Only accepted items count as covered." />
      <nav aria-label="Change week" className="mb-4 flex flex-wrap items-center gap-3">
        <Link className="underline" href={`?week=${shiftWeek(anchor, -1)}`}>Previous week</Link>
        <span className="font-medium">Week of {dayLabel(days[0])}</span>
        <Link className="underline" href={`?week=${shiftWeek(anchor, 1)}`}>Next week</Link>
        <Link className="underline" href="?">This week</Link>
      </nav>
      <ol className="space-y-3">
        {days.map((d) => {
          const dayAvail = (avail ?? []).filter((a) => a.day === d);
          return (
            <li key={d}>
              <Card>
                <h2 className="font-semibold">{dayLabel(d)}</h2>
                {byDay[d].length === 0 ? <p className="text-sm text-slate-700">Nothing planned.</p> : (
                  <ul className="mt-2 space-y-2">
                    {byDay[d].map((i) => (
                      <li key={i.id} className="flex flex-wrap items-center gap-2">
                        <span className="text-sm text-slate-700">{timeLabel(i.at!)}</span>
                        {i.kind === "task"
                          ? <Link href={`/circles/${circleId}/tasks/${i.id}`} className="underline">{i.title}</Link>
                          : <Link href={`/circles/${circleId}/appointments#appt-${i.id}`} className="underline">Appointment: {i.title}</Link>}
                        <AssignmentBadge status={i.status} name={c.nameOf(i.personId)} />
                        {conflicts.has(i.id) && <span className="rounded border border-red-700 bg-red-50 px-2 text-xs font-medium text-red-900">Conflict: {conflicts.get(i.id)}</span>}
                      </li>
                    ))}
                  </ul>
                )}
                {dayAvail.length > 0 && (
                  <ul className="mt-2 text-sm">
                    {dayAvail.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center gap-2">
                        {c.nameOf(a.user_id)}: {a.is_available ? "available" : "not available"}{a.note ? ` (${a.note})` : ""}
                        {a.user_id === c.user.id && <ActionButton action={clearAvailability} fields={{ circleId, availabilityId: a.id }}>Clear</ActionButton>}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </li>
          );
        })}
      </ol>
      {c.isHelper && (
        <Card className="mt-6">
          <h2 className="mb-3 text-lg font-semibold">Tell the circle when you can help</h2>
          <ActionForm action={setAvailability} resetOnSuccess>
            <input type="hidden" name="circleId" value={circleId} />
            <TextField name="day" label="Day" type="date" defaultValue={days[0]} />
            <SelectField name="isAvailable" label="Are you available?" options={[["yes", "Yes, I can help that day"], ["no", "No, I'm not available"]]} />
            <TextField name="note" label="Note" optional maxLength={120} hint="For example 'mornings only'." />
            <SubmitButton>Save</SubmitButton>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
