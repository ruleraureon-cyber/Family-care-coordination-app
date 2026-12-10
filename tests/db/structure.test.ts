/** Structural security checks run directly against Postgres. */
import { describe, it, expect, afterAll } from "vitest";
import pg from "pg";
import { admin, circleWithMembers, makeUser, ok } from "./helpers";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
const connected = db.connect();
afterAll(() => db.end());

describe("database structure", () => {
  it("every table in the public schema has row level security enabled", async () => {
    await connected;
    const r = await db.query(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
    expect(r.rows.map((x) => x.relname)).toEqual([]);
  });

  it("no column suggests clinical data (diagnosis, medication, symptoms)", async () => {
    await connected;
    const r = await db.query(`select table_name, column_name from information_schema.columns
      where table_schema = 'public' and column_name ~* '(diagnos|medicat|symptom|dose|clinical|condition|nhs_number|location_lat|latitude)'`);
    expect(r.rows).toEqual([]);
  });

  it("anonymous users cannot execute any public function", async () => {
    await connected;
    const r = await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`);
    expect(r.rows.map((x) => x.proname)).toEqual([]);
  });

  it("all SECURITY DEFINER functions pin search_path", async () => {
    await connected;
    const r = await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`);
    expect(r.rows.map((x) => x.proname)).toEqual([]);
  });
});

describe("two-step verification enforcement", () => {
  it("when required, sensitive actions need aal2 but leaving and withdrawing consent never do", async () => {
    await connected;
    const { owner, circleId } = await circleWithMembers();
    const member = await makeUser("Member");
    await db.query("update public.app_settings set mfa_required_for_coordinators = true");
    try {
      const inv = await owner.client.rpc("create_invitation", { p_circle: circleId, p_email: member.email, p_role: "member", p_valid_days: 7 });
      expect(inv.error?.hint).toBe("mfa_required");
      const exp = await owner.client.rpc("export_circle", { p_circle: circleId });
      expect(exp.error?.hint).toBe("mfa_required");
      // Narrowing access must always remain possible.
      const perms = ok(await owner.client.from("recipient_permissions").select("id").eq("circle_id", circleId));
      ok(await owner.client.rpc("revoke_permission", { p_permission: perms[0].id }));
      ok(await owner.client.rpc("leave_circle", { p_circle: circleId }));
    } finally {
      await db.query("update public.app_settings set mfa_required_for_coordinators = false");
    }
    expect(ok(await admin.from("care_circles").select("id").eq("id", circleId))).toEqual([]);
  });
});
