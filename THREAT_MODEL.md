# Threat model

Method: assets → actors → threats (STRIDE-style) → mitigations → tests → residual risk.
Focus areas from the spec: **coercive access, mistaken invitations, data leakage**.

## Assets
1. Circle content about a potentially vulnerable adult (tasks, appointments, updates, contacts, information).
2. The care recipient's control over sharing (permission records).
3. Membership and roles.
4. Accounts and sessions.
5. The integrity of "covered" status (people relying on it for real help).

## Actors
* Legitimate members acting within role (including mistakes).
* **A controlling family member** inside the circle (coercive control).
* A former member (left/removed) or someone with a stale invitation link.
* An unrelated signed-in user (cross-circle / IDOR attacker).
* An anonymous internet attacker.
* Someone with physical access to a shared device or lock screen.
* A malicious/compromised platform operator.

## Threats and mitigations

| # | Threat | Mitigation | Verified by |
|---|---|---|---|
| T1 | Cross-circle read/write, IDOR by guessing IDs | RLS on every table keyed on active membership; workflow functions re-check; pages 404 for non-members | `rls.test.ts` "cross-circle isolation and IDOR"; `structure.test.ts` RLS-on-every-table |
| T2 | Role escalation (member → coordinator/owner/recipient) | No client DML on `circle_members`/`care_circles.owner_id`; role changes only via `change_member_role` (owner/recipient, MFA when enabled); recipient role cannot be granted | "no role escalation" test |
| T3 | Relative shares adult's data without agreement | Nothing visible to non-recipients until a permission record exists; owner must choose basis and attest; once recipient joins only they can grant; recipient can revoke and remove anyone (incl. owner) | "recipient-led permissions" tests; E2E withdrawal test |
| T4 | **Coercive control**: controlling member monitors or pressures recipient | Recipient can remove owner (ownership passes to recipient); anyone can leave without MFA or reason; withdrawals never need MFA; private "coordinators only" posts; discreet notifications; no location; Quick exit (button + double-Escape, replaces history); safety page | DB + E2E tests; manual review |
| T5 | Mistaken invitation (wrong email / forwarded link) | Token 256-bit random, stored as SHA-256; bound to invitee email (must match signed-in email); single use; 1–14 day expiry; revocable; preview reveals nothing to the wrong account; rate-limited lookups | "invitations" tests |
| T6 | Notification leakage on shared lock screen / to wrong user | Notifications are in-app only (no push/email); text generated server-side without content; discreet default doesn't name circle; RLS limits to owner; only triggers can insert; coordinator-only posts don't notify members | "notifications" tests |
| T7 | Unaccepted task shown as covered | Trigger: only the assignee can set accepted/declined; new assignee → pending; recurrence creates *pending* requests; leaving/removal/role-downgrade releases tasks; UI says "Not covered yet" in words | "tasks are covered only when the assignee accepts", "recurring" tests; E2E |
| T8 | Secrets/clinical data stored | No clinical fields; Zod blocks codes/passwords/bank/card patterns; reminders for clinical words; length limits | unit tests; E2E door-code test; structure test for clinical column names |
| T9 | Audit tampering / repudiation | Audit/task_event rows written only by SECURITY DEFINER code; no client insert/update/delete | "audit trail" test |
| T10 | Account takeover of coordinator | Supabase password auth (min 10 chars), TOTP MFA, step-up redirect in proxy when factor enrolled, optional server-enforced `mfa_required_for_coordinators`; generic sign-in errors; Supabase auth rate limits | MFA enforcement test |
| T11 | Open redirect via `next` | `safeNext` allows only same-site relative paths | unit test |
| T12 | XSS / clickjacking / content sniffing | React escaping (no `dangerouslySetInnerHTML`); CSP; `frame-ancestors 'none'`; X-Frame-Options DENY; nosniff; no-referrer | Header check (curl) |
| T13 | CSRF on server actions | Next.js server actions check Origin; SameSite cookies | Framework behaviour |
| T14 | Abuse/flooding (invites, support, exports) | DB rate limits per user/circle; free-plan caps | rate-limit test |
| T15 | SECURITY DEFINER search_path hijack | Every definer function sets `search_path = ''` and schema-qualifies | structure test |
| T16 | Anonymous function execution | `revoke execute … from anon` on all public functions | structure test |
| T17 | Service-role key exposure | Server-only module (`server-only` import), used only for account deletion; never `NEXT_PUBLIC_` | Code review |
| T18 | Caching of personal pages | Cache Components off; protected routes `Cache-Control: private, no-store`; exports no-store | Header check |
| T19 | Operator snooping | Admin dashboard returns aggregates only; break-glass via documented, logged procedure | admin test |
| T20 | NULL-logic bypass in SQL authorisation | All boolean helpers coalesce; found and fixed during testing (export of another circle) | regression test in IDOR suite |

## Residual risks / hardening backlog
* CSP uses `'unsafe-inline'` for scripts (Next hydration). Move to nonce-based CSP.
* A coordinator can still see what is shared with coordinators; the model trusts the recipient's
  choices. A recipient under duress may not withdraw — the app cannot detect coercion (by design,
  no AI assessment). Signposting and easy exit are the mitigations.
* "Recipient agreed in person" and "legal authority stated" are **attestations, not verified**.
* Free-text fields can still contain health details despite reminders.
* No malware scanning needed (no uploads), but if uploads are added, signed short-lived URLs and
  storage RLS are required.
* Supabase project-level settings (leaked-password protection, CAPTCHA, SMTP, auth rate limits,
  PITR backups) must be configured in production — see docs/DEPLOYMENT.md.
* Independent penetration test and DPIA not yet done.
