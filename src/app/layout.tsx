import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { QuickExit } from "@/components/quick-exit";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: { default: "CareCircle", template: "%s · CareCircle" },
  description: "Help family members stay organised and work together around everyday practical support.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

async function getUnreadCount(): Promise<number | null> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims) return null;
    const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
    return count ?? 0;
  } catch {
    return null;
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const unread = await getUnreadCount();
  const signedIn = unread !== null;
  return (
    <html lang="en-GB">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-3">
          Skip to main content
        </a>
        <header className="border-b border-slate-300 bg-white">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
            <Link href={signedIn ? "/circles" : "/"} className="text-lg font-bold text-teal-900">CareCircle</Link>
            <nav aria-label="Main" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {signedIn ? (
                <>
                  <Link href="/circles" className="underline-offset-4 hover:underline">My circles</Link>
                  <Link href="/notifications" className="underline-offset-4 hover:underline">
                    Notifications{unread ? <span className="ml-1 rounded-full bg-teal-800 px-2 text-white">{unread}<span className="sr-only"> unread</span></span> : null}
                  </Link>
                  <Link href="/account" className="underline-offset-4 hover:underline">Account</Link>
                </>
              ) : (
                <>
                  <Link href="/auth/sign-in" className="underline-offset-4 hover:underline">Sign in</Link>
                  <Link href="/auth/sign-up" className="underline-offset-4 hover:underline">Create account</Link>
                </>
              )}
              <Link href="/safety" className="font-semibold text-red-900 underline-offset-4 hover:underline">Safety &amp; emergencies</Link>
              <QuickExit />
            </nav>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-5xl px-4 py-6">{children}</main>
        <footer className="mt-12 border-t border-slate-300 bg-white">
          <div className="mx-auto max-w-5xl space-y-2 px-4 py-6 text-sm text-slate-700">
            <p><strong>CareCircle is not monitored</strong> and cannot send help. In an emergency call 999. For urgent medical advice call NHS 111.</p>
            <p>CareCircle helps families organise practical tasks. It is not a care provider, a medical service or an emergency service.</p>
            <nav aria-label="Footer" className="flex flex-wrap gap-4">
              <Link href="/safety" className="underline">Safety &amp; safeguarding</Link>
              <Link href="/privacy" className="underline">Privacy notice</Link>
              <Link href="/terms" className="underline">Terms</Link>
              <Link href="/support" className="underline">Get help</Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
