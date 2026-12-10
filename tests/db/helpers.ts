import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!url || !anon || !service) {
  throw new Error("DB tests need a running local Supabase. Run `npx supabase start && ./scripts/write-local-env.sh`.");
}

export const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

export type TestUser = { id: string; email: string; client: SupabaseClient; name: string };

const PASSWORD = "test-password-1234";

export async function makeUser(name: string): Promise<TestUser> {
  const email = `${name.toLowerCase()}-${randomUUID().slice(0, 8)}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { display_name: name },
  });
  if (error) throw error;
  const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: signInError } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (signInError) throw signInError;
  return { id: data.user.id, email, client, name };
}

export async function makeAnon(): Promise<SupabaseClient> {
  return createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Unwraps a Supabase response, throwing on error. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function ok<T>(res: { data: T; error: unknown }): NonNullable<T> & any {
  if (res.error) throw res.error;
  return res.data as NonNullable<T>;
}

export const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Owner creates a circle for someone else, records in-person agreement for everything. */
export async function circleWithMembers(opts?: { grant?: boolean }) {
  const owner = await makeUser("Owner");
  const circleId = ok(
    await owner.client.rpc("create_circle", {
      p_name: "Test circle",
      p_recipient_name: "Mum",
      p_setup_for: "someone_else",
      p_scope_acknowledged: true,
    }),
  ) as string;
  if (opts?.grant !== false) {
    ok(
      await owner.client.rpc("record_permission", {
        p_circle: circleId,
        p_purpose: "Coordinate practical help",
        p_categories: ["tasks", "appointments", "updates", "contacts", "important_info"],
        p_roles: ["coordinator", "member"],
        p_basis: "recipient_agreed_in_person",
        p_review_by: inDays(90),
        p_attested: true,
      }),
    );
  }
  return { owner, circleId };
}

export async function invite(by: TestUser, circleId: string, who: TestUser, role: string) {
  const rows = ok(
    await by.client.rpc("create_invitation", { p_circle: circleId, p_email: who.email, p_role: role, p_valid_days: 7 }),
  ) as { invitation_id: string; token: string }[];
  return rows[0];
}

export async function join(by: TestUser, circleId: string, who: TestUser, role: string) {
  const inv = await invite(by, circleId, who, role);
  ok(await who.client.rpc("accept_invitation", { p_token: inv.token }));
  return inv;
}
