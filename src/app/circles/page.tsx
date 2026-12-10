import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { Alert, ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";
import { ROLE_LABEL, type Role } from "@/lib/circle";

export const metadata: Metadata = { title: "My circles" };

export default async function Circles({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { supabase, user } = await requireUser("/circles");
  const { data: memberships } = await supabase.from("circle_members").select("role, circle_id").eq("user_id", user.id).eq("status", "active");
  const ids = (memberships ?? []).map((m) => m.circle_id);
  const { data: circles } = ids.length ? await supabase.from("care_circles").select("id, name, recipient_display_name, owner_id").in("id", ids).order("created_at") : { data: [] };
  const roleOf = new Map((memberships ?? []).map((m) => [m.circle_id, m.role as Role]));
  const ownsOne = (circles ?? []).some((c) => c.owner_id === user.id);

  return (
    <div>
      <PageHeader title="My circles" intro="A circle is a private space for the people helping one person with everyday practical support.">
        {!ownsOne && <ButtonLink href="/circles/new">Start a circle</ButtonLink>}
      </PageHeader>
      <div className="space-y-4">
        {sp.left && <Alert tone="success" role="status">You have left the circle. You no longer have access to it.</Alert>}
        {sp.deleted && <Alert tone="success" role="status">The circle and everything in it has been deleted.</Alert>}
        {(circles ?? []).length === 0 ? (
          <EmptyState>
            You&apos;re not in any circles yet. You can <Link href="/circles/new" className="underline">start one</Link>, or ask a family member to invite you.
            Invitations arrive as a link.
          </EmptyState>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {circles!.map((c) => (
              <li key={c.id}>
                <Card>
                  <h2 className="text-lg font-semibold"><Link href={`/circles/${c.id}`} className="underline">{c.name}</Link></h2>
                  <p className="text-slate-700">Supporting {c.recipient_display_name}</p>
                  <p className="text-sm text-slate-700">Your role: {ROLE_LABEL[roleOf.get(c.id)!]}{c.owner_id === user.id ? " (owner)" : ""}</p>
                </Card>
              </li>
            ))}
          </ul>
        )}
        {ownsOne && <p className="text-sm text-slate-700">The free plan includes one circle that you own. You can still be invited to other circles.</p>}
      </div>
    </div>
  );
}
