import type { Metadata } from "next";
import { Alert } from "@/components/ui";

export const metadata: Metadata = { title: "Terms (draft)" };

export default function Terms() {
  return (
    <article className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">Terms of use</h1>
      <Alert tone="warning" title="Draft for pilot — not yet reviewed">These terms must be reviewed by a solicitor before launch.</Alert>
      <ol className="list-decimal space-y-2 pl-5">
        <li>CareCircle is a tool for organising practical, non-medical help. It is not a care provider, medical service, monitoring service or emergency service.</li>
        <li>Nobody monitors CareCircle. It cannot send help. In an emergency call 999.</li>
        <li>Only share another adult&apos;s information with their informed agreement, or where you have appropriate legal authority. Creating a circle does not give you authority over anyone.</li>
        <li>Do not add medical details, codes, passwords or financial details.</li>
        <li>Be respectful. Do not use CareCircle to monitor, pressure or control anyone.</li>
        <li>You can stop using CareCircle, leave circles and delete your account at any time.</li>
        <li>The free plan includes one circle you own with up to 6 people. Paid plans are not yet available; you will never be charged without clearly agreeing first.</li>
      </ol>
    </article>
  );
}
