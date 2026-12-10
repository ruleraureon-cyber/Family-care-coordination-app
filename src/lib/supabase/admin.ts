import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

/**
 * Service-role client. Bypasses RLS. Used ONLY to delete an auth account after
 * the user has re-authenticated and `prepare_account_deletion` has succeeded.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createClient(publicEnv().url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
