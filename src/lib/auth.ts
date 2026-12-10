import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Returns the signed-in user (verified with the auth server) or redirects to sign in. */
export async function requireUser(next?: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect(`/auth/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return { supabase, user: data.user };
}

/** Only allow same-site relative redirects. */
export function safeNext(next: unknown, fallback = "/circles"): string {
  if (typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
