import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Card } from "@/components/ui";
import { EMERGENCY, SAFEGUARDING, CONTACTS_LAST_CHECKED, type SafetyContact } from "@/lib/safety-contacts";

export const metadata: Metadata = { title: "Safety, emergencies and safeguarding" };

function ContactList({ items }: { items: SafetyContact[] }) {
  return (
    <ul className="space-y-3">
      {items.map((c) => (
        <li key={c.name} className="rounded-md border border-slate-300 bg-white p-3">
          <p className="font-semibold">{c.name}{c.number && <> — <a href={`tel:${c.number.replace(/\s/g, "")}`} className="underline">{c.number}</a></>}</p>
          <p className="text-slate-800">{c.when}</p>
          <p className="text-sm text-slate-600">Source: <a href={c.source} className="underline" rel="noreferrer">{new URL(c.source).hostname}</a></p>
        </li>
      ))}
    </ul>
  );
}

export default function SafetyPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Safety, emergencies and safeguarding</h1>
      <Alert tone="danger" title="If someone is in immediate danger, call 999 now.">
        <p>CareCircle is <strong>not monitored</strong>. Nobody reads messages or tasks as they are written, and the app <strong>cannot send help</strong> or alert anyone. Do not rely on CareCircle to keep anyone safe.</p>
      </Alert>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Emergencies and urgent help</h2>
        <ContactList items={EMERGENCY} />
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Worried about abuse, neglect, exploitation or someone&apos;s safety</h2>
        <p className="mb-3 text-slate-800">Abuse can be physical, emotional, sexual, financial or neglect, and can come from family, friends or paid carers. You don&apos;t need proof to ask for advice.</p>
        <ContactList items={SAFEGUARDING} />
        <p className="mt-3 text-sm text-slate-700">Contact details last checked by the CareCircle team on {CONTACTS_LAST_CHECKED}. Check the organisation&apos;s own website for opening hours.</p>
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-semibold">If you feel pressured or controlled through CareCircle</h2>
        <ul className="list-disc space-y-1 pl-5 text-slate-800">
          <li>You can <strong>leave any circle at any time</strong> from the circle&apos;s settings page. Nobody can stop you.</li>
          <li>If you are the person being supported, you can <strong>remove anyone</strong> from your circle and <strong>withdraw any sharing permission</strong>.</li>
          <li>Notifications are <strong>discreet by default</strong> and never show task or message details.</li>
          <li>CareCircle <strong>never tracks location</strong>.</li>
          <li>Use the <strong>Quick exit</strong> button (or press Escape twice) to leave this site immediately.</li>
          <li>You can contact us privately through <Link href="/support" className="underline">Get help</Link>. We are not an emergency service and may not reply straight away.</li>
        </ul>
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-semibold">Decisions about capacity and legal authority</h2>
        <p className="text-slate-800">
          Being a spouse, adult child or next of kin does not automatically give anyone the right to see or share another adult&apos;s information
          or make decisions for them. If you are unsure whether someone can make a particular decision, or who has authority
          (for example under a registered Lasting Power of Attorney for health and welfare, or a court-appointed deputy),
          ask a qualified professional such as their GP, social worker, or a solicitor. CareCircle does not make these decisions.
        </p>
        <p className="mt-2 text-sm"><a className="underline" href="https://www.gov.uk/power-of-attorney" rel="noreferrer">GOV.UK: Lasting power of attorney</a> · <a className="underline" href="https://www.gov.uk/become-deputy" rel="noreferrer">GOV.UK: Deputies</a></p>
      </Card>
    </div>
  );
}
