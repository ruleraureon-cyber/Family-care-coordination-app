import Link from "next/link";

export default function NotFound() {
  return (
    <div className="max-w-xl space-y-3">
      <h1 className="text-2xl font-semibold">Page not found or not shared with you</h1>
      <p>This page doesn&apos;t exist, or you don&apos;t have access to it. Some information is only visible once the person being supported has agreed to share it with your role.</p>
      <p><Link href="/circles" className="underline">Go to my circles</Link> · <Link href="/support" className="underline">Get help</Link></p>
    </div>
  );
}
