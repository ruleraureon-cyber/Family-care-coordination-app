# Incident response, backup/restore and break-glass

## Severity
* **SEV1** — confirmed or likely personal-data breach; cross-circle exposure; auth bypass; service-role key leak.
* **SEV2** — security control failure without evidence of exposure; prolonged outage.
* **SEV3** — minor defect, no data impact.

## Breach procedure (SEV1)
1. **Contain** (first hour): rotate exposed keys (Supabase dashboard → API → regenerate service role/JWT secret; redeploy with new env); disable sign-ups if needed; revoke sessions (`auth.sessions` delete for affected users); take the app offline (maintenance page) if exposure is ongoing.
2. **Preserve evidence**: export Supabase logs (API, Auth, Postgres) and `audit_events` for the window.
3. **Assess** with the data-protection lead: what data, whose, how many, likely harm. Special consideration for vulnerable adults and coercion risk (e.g. a removed controlling member regaining access).
4. **Notify**: ICO within 72 hours of awareness if reportable; affected individuals without undue delay if high risk — written carefully so notification itself does not endanger anyone (discreet wording; do not notify via channels a controlling person may see).
5. **Fix and verify**: regression test added to `tests/db` before redeploy.
6. **Review**: post-incident review within 10 working days; update THREAT_MODEL.md.

## Backups and restore
* Production: enable Supabase **Point-in-Time Recovery** (paid add-on — requires approval) or at minimum daily backups (plan-dependent).
* Additionally take an encrypted logical dump daily: `pg_dump --format=custom "$DB_URL" > carecircle-$(date +%F).dump`, stored in a separate UK/EU location with 30-day retention.
* **Restore test (quarterly and before pilot):**
  1. Create a scratch Supabase project (or `npx supabase start` locally).
  2. `pg_restore --clean --if-exists --no-owner -d "$SCRATCH_DB_URL" carecircle-YYYY-MM-DD.dump`
  3. Run `npm run test:db` against the scratch project and spot-check row counts with `admin_service_health`.
  4. Record date, duration, result in the ops log. Delete the scratch copy.
* Deleted user data persists in backups until they expire; the privacy notice must say so.

## Break-glass access to circle content
Only for: legal obligation, security investigation, or a user's explicit written request for help.
1. Two people: requester + approver (data-protection lead).
2. Record reason, scope, ticket id **before** access.
3. Access via SQL editor with service role, read-only queries scoped to the specific circle.
4. Insert an audit row: `insert into public.audit_events (circle_id, circle_ref, action, target_type, detail) values ('<circle>', '<circle>', 'break_glass_access', 'circle', '{"ticket":"…","approver":"…"}');` — it appears in the circle's access history.
5. Review all break-glass entries monthly.
