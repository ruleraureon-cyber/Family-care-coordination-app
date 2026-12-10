"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth";
import { signUpSchema, fieldErrors } from "@/lib/validation";
import { publicEnv } from "@/lib/env";
import type { ActionResult } from "@/lib/action";

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : publicEnv().siteUrl;
}

export async function signUp(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: "Please check the form." };
  const next = safeNext(formData.get("next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName },
      emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return { ok: false, message: error.message.includes("already") ? "An account with that email may already exist. Try signing in." : "We couldn't create your account. Please try again." };
  if (!data.session) {
    return { ok: true, message: "Check your email for a link to confirm your account. The link takes you straight back here." };
  }
  redirect(next);
}

const signInSchema = z.object({ email: z.email("Please enter your email").trim().toLowerCase(), password: z.string().min(1, "Please enter your password") });

export async function signIn(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  // Same message whether the email exists or not.
  if (error) return { ok: false, message: error.status === 429 ? "Too many attempts. Please wait a few minutes." : "That email and password don't match. Please try again." };
  redirect(safeNext(formData.get("next")));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function requestPasswordReset(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const email = z.email().safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!email.success) return { ok: false, errors: { email: "Please enter a valid email address" } };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email.data, { redirectTo: `${await origin()}/auth/callback?next=/auth/update-password` });
  // Never reveal whether an account exists.
  return { ok: true, message: "If there is an account for that email, we have sent a link to reset the password." };
}

export async function updatePassword(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const pw = z.string().min(10, "Use at least 10 characters").max(72).safeParse(formData.get("password"));
  if (!pw.success) return { ok: false, errors: { password: pw.error.issues[0].message } };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: pw.data });
  if (error) return { ok: false, message: "We couldn't update your password. The link may have expired — request a new one." };
  return { ok: true, message: "Your password has been changed." };
}

export async function verifyMfa(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ok: false, errors: { code: "Enter the 6-digit code from your authenticator app" } };
  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp.find((f) => f.status === "verified");
  if (!factor) return { ok: false, message: "No authenticator app is set up for this account." };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) return { ok: false, errors: { code: "That code didn't work. Check the time on your phone and try again." } };
  redirect(safeNext(formData.get("next")));
}
