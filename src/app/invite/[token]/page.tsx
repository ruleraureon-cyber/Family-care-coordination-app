import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Alert, Card, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/form";
import { acceptInvite } from "@/app/actions/circle";
import { signOut } from "@/app/actions/auth";
import { ROLE_LABEL, type Role } from "@/lib/circle";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Invitation", referrer: "no-referrer" };

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { supabase, user } = await requireUser(`/invite/${token}`);
  const valid = /^[0-9a-f]{64}$/.test(token);
  const { data } = valid ? await supabase.rpc("preview_invitation", { p_token: token }) : { data: [{ state: "not_found" }] };
  const inv = (data as { state: string; circle_name: string; recipient_name: string; role: Role; inviter_name: string; expires_at: string }[] | null)?.[0];

  if (!inv || inv.state !== "valid") {
    const msg: Record<string, string> = {
      not_found: "This invitation link isn't valid. Check you copied the whole link.",
      revoked: "This invitation has been withdrawn.",
      used: "This invitation has already been used.",
      expired: "This invitation has expired. Ask the person who invited you to send a new one.",
      wrong_account: `This invitation was sent to a different email address. You're signed in as ${user.email}.`,
    };
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <PageHeader title="Invitation" />
        <Alert tone="warning">{msg[inv?.state ?? "not_found"] ?? msg.not_found}</Alert>
        {inv?.state === "wrong_account" && <form action={signOut}><button className="underline">Sign out and use a different account</button></form>}
        <p><Link href="/circles" className="underline">Go to my circles</Link></p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <PageHeader title={`Join "${inv.circle_name}"`} />
      <Card>
        <p>{inv.inviter_name ?? "Someone"} has invited you to help {inv.recipient_name} as a <strong>{ROLE_LABEL[inv.role]}</strong>.</p>
        <p className="mt-2 text-sm text-slate-700">Invitation expires {formatDateTime(inv.expires_at)}.</p>
      </Card>
      <Alert tone="info" title="Before you join">
        <ul className="list-disc space-y-1 pl-5">
          <li>CareCircle is for practical help only. It is not monitored and is not an emergency service.</li>
          <li>You&apos;ll only see what {inv.recipient_name} has agreed to share with your role.</li>
          <li>Please don&apos;t add medical details, codes or passwords.</li>
          <li>You can leave the circle at any time. Notifications are discreet by default; you can change them in your account.</li>
        </ul>
      </Alert>
      <ActionForm action={acceptInvite}>
        <input type="hidden" name="token" value={token} />
        <SubmitButton pendingText="Joining…">Accept and join</SubmitButton>
      </ActionForm>
      <p><Link href="/circles" className="underline">Not now</Link> — you can ignore this invitation and it will expire.</p>
    </div>
  );
}
