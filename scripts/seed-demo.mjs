// Seeds clearly fictional demo data into a LOCAL Supabase stack.
// Refuses to run against any non-local URL.
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  console.error("Refusing to seed: NEXT_PUBLIC_SUPABASE_URL must be a local URL.");
  process.exit(1);
}
const admin = createClient(url, service, { auth: { persistSession: false } });
const PASSWORD = "demo-password-1234";
const must = (r) => { if (r.error) throw r.error; return r.data; };

async function user(name, email) {
  for (let page = 1; ; page++) {
    const { data: list } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    const existing = list.users.find((u) => u.email === email);
    if (existing) {
      await admin.from("care_circles").delete().eq("owner_id", existing.id);
      must(await admin.auth.admin.deleteUser(existing.id));
      break;
    }
    if (list.users.length < 200) break;
  }
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { display_name: name } });
  if (error) throw error;
  const client = createClient(url, anon, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email, password: PASSWORD });
  return { id: data.user.id, email, client };
}

const priya = await user("Priya (demo)", "priya@demo.carecircle.test");
const sam = await user("Sam (demo)", "sam@demo.carecircle.test");
const jo = await user("Jo (demo)", "jo@demo.carecircle.test");

const circleId = must(await priya.client.rpc("create_circle", { p_name: "Helping Mum (demo)", p_recipient_name: "Mum", p_setup_for: "someone_else", p_scope_acknowledged: true }));
const review = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
must(await priya.client.rpc("record_permission", {
  p_circle: circleId, p_purpose: "Demo: share out shopping, lifts and household jobs",
  p_categories: ["tasks", "appointments", "updates", "contacts"], p_roles: ["coordinator", "member"],
  p_basis: "recipient_agreed_in_person", p_review_by: review, p_attested: true, p_notes: "Fictional demo data",
}));
for (const [who, role] of [[sam, "coordinator"], [jo, "member"]]) {
  const inv = must(await priya.client.rpc("create_invitation", { p_circle: circleId, p_email: who.email, p_role: role, p_valid_days: 7 }))[0];
  must(await who.client.rpc("accept_invitation", { p_token: inv.token }));
}
const at = (days, hour) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
must(await priya.client.from("tasks").insert([
  { circle_id: circleId, created_by: priya.id, title: "Weekly food shop", category: "shopping", due_at: at(2, 10), recurrence: "weekly", assignee_id: jo.id },
  { circle_id: circleId, created_by: priya.id, title: "Put the bins out", category: "household", due_at: at(1, 18) },
  { circle_id: circleId, created_by: priya.id, title: "Call the council about the blue badge renewal", category: "admin", due_at: at(5, 11), assignee_id: priya.id, assignment_status: "accepted" },
], { defaultToNull: false }));
must(await priya.client.from("appointments").insert({ circle_id: circleId, created_by: priya.id, title: "Optician", starts_at: at(3, 14), location: "High Street (demo)", transport_needed: true, transport_notes: "Needs a lift", companion_id: sam.id }));
must(await sam.client.from("updates").insert({ circle_id: circleId, author_id: sam.id, body: "Popped round today — fridge restocked and the garden gate is fixed. (Demo)" }));
must(await priya.client.from("contacts").insert({ circle_id: circleId, created_by: priya.id, name: "Neighbour (demo)", relationship: "Neighbour", phone: "01632 960000", is_emergency_contact: true }));

console.log(`Seeded demo circle ${circleId}.\nSign in at http://localhost:3000 as priya@ / sam@ / jo@demo.carecircle.test with password ${PASSWORD}`);
