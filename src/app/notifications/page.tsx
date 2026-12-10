import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/form";
import { clearNotifications, markAllNotificationsRead, markNotificationRead } from "@/app/actions/account";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Notifications" };

export default async function Notifications() {
  const { supabase } = await requireUser("/notifications");
  const { data: items } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(100);
  return (
    <div className="max-w-2xl">
      <PageHeader title="Notifications" intro={<>Discreet by default. <Link href="/account#notifications" className="underline">Change settings</Link>.</>}>
        {(items ?? []).length > 0 && <>
          <ActionButton action={markAllNotificationsRead} fields={{}}>Mark all read</ActionButton>
          <ActionButton action={clearNotifications} fields={{}} confirm="Delete all notifications?">Clear all</ActionButton>
        </>}
      </PageHeader>
      {(items ?? []).length === 0 ? <EmptyState>No notifications.</EmptyState> : (
        <ul className="space-y-2">
          {items!.map((n) => (
            <li key={n.id}>
              <Card className={n.read_at ? "opacity-80" : "border-teal-800"}>
                <p className="text-sm text-slate-700">{formatDateTime(n.created_at)} · {n.read_at ? "Read" : "Unread"}</p>
                <p>{n.link ? <Link href={n.link} className="underline">{n.message}</Link> : n.message}</p>
                {!n.read_at && <div className="mt-2"><ActionButton action={markNotificationRead} fields={{ notificationId: n.id }}>Mark read</ActionButton></div>}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
