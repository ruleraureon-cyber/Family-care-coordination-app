import Link from "next/link";
import { Alert, ButtonLink, Card } from "@/components/ui";

export default function Home() {
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h1 className="text-3xl font-bold text-slate-900">Help your family stay organised around everyday support</h1>
        <p className="max-w-2xl text-lg text-slate-800">
          CareCircle is a shared, private space where family members can agree who is doing the shopping,
          who is giving a lift to an appointment, and what has been arranged — with the person being supported
          in control of what is shared.
        </p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/auth/sign-up">Create an account</ButtonLink>
          <ButtonLink href="/auth/sign-in" variant="secondary">Sign in</ButtonLink>
        </div>
      </section>

      <Alert tone="warning" title="What CareCircle is not">
        <ul className="list-disc space-y-1 pl-5">
          <li>It is <strong>not a medical record</strong> and has no place for diagnoses, symptoms or medication.</li>
          <li>It is <strong>not an emergency or monitoring service</strong>. Nobody watches it, and it cannot send help. In an emergency call 999.</li>
          <li>It is <strong>not a care provider</strong> and does not replace the NHS, social care or professional advice.</li>
          <li>It does <strong>not decide</strong> who has authority to make decisions for someone, or whether someone is safe.</li>
        </ul>
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">Share out practical tasks</h2>
          <p className="mt-1 text-slate-700">Shopping, lifts, household jobs and phone calls. A task only counts as covered when the person asked has accepted it.</p>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">Plan appointments and transport</h2>
          <p className="mt-1 text-slate-700">Record when and where, and who is going along. Organisational reminders only — keep the provider&apos;s own reminders too.</p>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">The person supported stays in control</h2>
          <p className="mt-1 text-slate-700">They agree what is shared and with whom, can change their mind at any time, and can see a history of who changed what.</p>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">Private and discreet</h2>
          <p className="mt-1 text-slate-700">Invitation-only circles. Notifications don&apos;t reveal details. Anyone can leave at any time, and you can export or delete your data.</p>
        </Card>
      </div>

      <p className="text-slate-700">
        Worried about someone&apos;s safety? <Link href="/safety" className={"underline font-semibold"}>See who to contact</Link>.
      </p>
    </div>
  );
}
