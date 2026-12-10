import Link from "next/link";
import { getCircle, ROLE_LABEL } from "@/lib/circle";
import { CircleNav } from "./nav";

export default async function CircleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ circleId: string }> }) {
  const { circleId } = await params;
  const c = await getCircle(circleId);
  const links: [string, string][] = [
    ["", "Overview"],
    ...(c.access.tasks ? ([["/tasks", "Tasks"], ["/rota", "Rota"]] as [string, string][]) : []),
    ...(c.access.appointments ? ([["/appointments", "Appointments"]] as [string, string][]) : []),
    ...(c.access.updates ? ([["/updates", "Updates"]] as [string, string][]) : []),
    ...(c.access.contacts ? ([["/contacts", "Contacts"]] as [string, string][]) : []),
    ...(c.access.important_info ? ([["/info", "Information"]] as [string, string][]) : []),
    ["/members", "People"],
    ["/consent", "Sharing"],
    ...(c.isLead ? ([["/history", "History"]] as [string, string][]) : []),
    ["/settings", "Leave / settings"],
  ];
  return (
    <div>
      <div className="mb-4">
        <p className="text-sm text-slate-700"><Link href="/circles" className="underline">My circles</Link> /</p>
        <p className="text-xl font-semibold text-slate-900">{c.circle.name}</p>
        <p className="text-sm text-slate-700">Supporting {c.circle.recipient_display_name} · You are: {ROLE_LABEL[c.role]}{c.isOwner ? " (owner)" : ""}</p>
      </div>
      <CircleNav base={`/circles/${circleId}`} links={links} />
      <div className="mt-6">{children}</div>
    </div>
  );
}
