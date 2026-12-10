# Deployment runbook

> **Nothing has been deployed.** Production deployment, paid plans (Supabase Pro for MFA
> enforcement at scale/PITR, hosting, SMTP) and any real data require explicit approval and the
> Required items in PILOT_CHECKLIST.md.

## 1. Supabase project
1. Create a project in a **UK or EU region** (e.g. London `eu-west-2`).
2. Install CLI (already a dev dependency): `npx supabase login` then `npx supabase link --project-ref <ref>`.
3. Apply migrations: `npx supabase db push` (applies `supabase/migrations/*` in order).
4. Auth settings (Dashboard → Authentication):
   * Site URL = `https://<your-domain>`; Redirect URLs = `https://<your-domain>/auth/callback`.
   * **Confirm email: ON.** Minimum password length 10. Enable leaked-password protection.
   * MFA: enable TOTP enrol + verify.
   * SMTP: configure a UK/EU-hosted provider (approval needed) and edit email templates to be discreet (no circle names).
   * Rate limits and CAPTCHA (Turnstile/hCaptcha) on sign-up/sign-in.
5. Database settings: enable backups/PITR; enable `pg_cron` and schedule escalation:
   ```sql
   select cron.schedule('escalate-uncovered', '0 * * * *',
     $$select public.escalate_unassigned_tasks(id) from public.care_circles$$);
   ```
6. Turn on MFA enforcement for sensitive actions:
   `update public.app_settings set mfa_required_for_coordinators = true;`
7. Add platform admins (only after MFA enrolled):
   `insert into public.platform_admins (user_id) values ('<auth user id>');`
8. Disable Storage/Realtime/Edge Functions if unused (they are not used).

## 2. Hosting (Next.js, Node 22)
Any Node host that supports Next.js 16 in a UK/EU region (e.g. Vercel with `lhr1` region, or a container on a UK cloud).
1. Environment variables (see `.env.example`):
   * `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   * `SUPABASE_SERVICE_ROLE_KEY` — **server-only secret**; mark as sensitive; never expose to the client.
   * `NEXT_PUBLIC_SITE_URL=https://<your-domain>`
2. Build and start: `npm ci && npm run build && npm run start` (or platform equivalent).
3. HTTPS only. The app sends HSTS, CSP, X-Frame-Options, nosniff, no-referrer headers.
4. Add host-level/WAF IP rate limiting for `/auth/*` and server-action POSTs.

## 3. Release procedure
1. CI green on the release commit (lint, typecheck, unit, DB, build, E2E).
2. `npx supabase db push --dry-run` → review → `npx supabase db push`.
3. Deploy the app build.
4. Smoke test: sign up (test account), create circle, record permission, create task, invite (second test account), accept, leave, delete both test accounts.
5. Check admin service health.

## 4. Rollback
* App: redeploy the previous build.
* Database: migrations are forward-only. Write a corrective migration; for data loss, restore per docs/INCIDENT_RESPONSE.md.
* Emergency pause: disable sign-ups (Auth settings) and/or put the host into maintenance mode.

## Local development
```bash
npm ci
npx supabase start            # needs Docker
./scripts/write-local-env.sh  # writes .env.local from the local stack
npm run dev                   # http://localhost:3000
npm run seed:demo             # optional fictional demo data
```
