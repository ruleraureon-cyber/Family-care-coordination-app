# Known limitations

Honest list of what the MVP does **not** do, or does only partially.

## Not connected (by design, pending approval)
* **No email/SMS/push sending.** Invitations are one-time links the inviter copies and sends. In-app notifications only. Auth emails (confirm, reset) need a production SMTP provider configured in Supabase.
* **No billing.** "Plus" plan is not purchasable; only free-tier limits are enforced.
* **No AI features.**
* **No file uploads / storage.** Documents are tracked by location only.

## Product gaps
* Calendar export (iCal) and external calendar sync are not built.
* Recurring tasks advance only when the current occurrence is completed (no "skip this week").
* Escalation of uncovered tasks runs when a member opens the circle overview; for timely escalation schedule `select public.escalate_unassigned_tasks(id) from public.care_circles;` hourly with `pg_cron` in production.
* Overdue consent reviews are flagged, not auto-expired.
* No in-app break-glass support access (documented manual procedure only).
* Admin dashboard has no admin management UI; admins are added by SQL.
* Times are always shown in UK time (Europe/London).
* English only.

## Security/privacy caveats
* CSP allows inline scripts (Next.js); nonce-based CSP is a backlog item.
* Consent bases "agreed in person" and "legal authority stated" are attestations, not verified.
* Free text may still contain health information despite reminders.
* Rate limits are per user/circle in the DB; add edge/IP rate limiting at the host (e.g. WAF) for production.
* MFA recovery is a manual support process (identity verification), not self-service.
* The secret/safety word lists are simple patterns: they will have false positives and negatives.

## Testing caveats
* MFA enrolment/challenge, password reset emails and email confirmation are not covered by automated E2E.
* Automated accessibility checks (axe) catch only part of WCAG; manual audit outstanding.
* CI workflow is written but has not yet run on GitHub Actions.
