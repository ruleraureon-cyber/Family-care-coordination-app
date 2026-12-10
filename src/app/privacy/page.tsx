import type { Metadata } from "next";
import { Alert } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy notice (draft)" };

export default function Privacy() {
  return (
    <article className="prose max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">Privacy notice</h1>
      <Alert tone="warning" title="Draft for pilot — not yet reviewed">
        This notice is a working draft. It must be reviewed by a UK data-protection specialist, and the controller
        identity, lawful bases, retention periods and processors confirmed, before any real personal data is collected.
      </Alert>
      <h2 className="text-xl font-semibold">What we collect</h2>
      <ul className="list-disc pl-5">
        <li>Account: your email address, a display name, and sign-in security data (including two-step verification if you turn it on).</li>
        <li>Circle content you and your family add: practical tasks, appointment times and places, short updates, contacts, document locations, availability.</li>
        <li>Records of sharing permissions and an activity history (who did what, when) to keep everyone accountable.</li>
        <li>Support requests you send us.</li>
      </ul>
      <h2 className="text-xl font-semibold">What we deliberately do not collect</h2>
      <p>No diagnoses, symptoms, medication, clinical notes, location tracking, door or alarm codes, passwords or bank details. The app actively blocks some of these and reminds you not to add others.</p>
      <h2 className="text-xl font-semibold">Who can see it</h2>
      <p>Only people in your circle, according to their role and the permissions the person being supported has agreed. CareCircle staff do not routinely access circle content. Exceptional access for security or legal reasons is logged and reviewed.</p>
      <h2 className="text-xl font-semibold">Your rights</h2>
      <p>You can download your data and delete your account from your Account page at any time. You can leave any circle. The owner or the person being supported can export or delete a whole circle. You can also contact us to exercise your other UK GDPR rights, and you can complain to the Information Commissioner&apos;s Office (ico.org.uk).</p>
      <h2 className="text-xl font-semibold">No selling, no advertising</h2>
      <p>We do not sell data and do not show advertising. We do not use analytics cookies. We use only the cookies needed to keep you signed in.</p>
      <h2 className="text-xl font-semibold">To be confirmed before launch</h2>
      <ul className="list-disc pl-5">
        <li>Controller name and contact details; DPO or privacy contact.</li>
        <li>Lawful basis for each purpose, and the UK GDPR Article 9 condition if any special category data is processed.</li>
        <li>Retention periods (proposed: circle data kept until deleted; activity history 2 years; support requests 1 year).</li>
        <li>Processors (hosting, database, email) and any international transfers with safeguards.</li>
      </ul>
    </article>
  );
}
