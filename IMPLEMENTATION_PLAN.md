# CareCircle — implementation plan

Status: **MVP built and tested locally. Not launch-ready.** See "Release gates" below and
[docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md).

## Scope

CareCircle coordinates **practical, non-clinical** support for an adult. It is not a care
provider, clinical record, monitoring or emergency service, and it makes no decisions about
capacity, legal authority, safeguarding risk or clinical urgency.

Deliberately **not built** (and guarded against): medication, diagnosis, symptoms, triage,
treatment, remote monitoring, fall detection, location tracking, emergency dispatch, AI risk or
capacity assessment, a care-provider marketplace, advertising, data selling.

No AI/LLM features are included in the MVP. Nothing in the spec required one, and every
safety-related prompt (safeguarding signposting, clinical-detail reminder, secret detection) is a
deterministic, versioned word/pattern list in `src/lib/safety.ts` that a person can review.

## Stack (as specified)

| Layer | Choice |
|---|---|
| App | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4 |
| Data/auth | Supabase: Postgres + Row Level Security, Supabase Auth (email/password, TOTP MFA) |
| Validation | Zod 4 on every server action; Postgres constraints and functions as the final authority |
| Tests | Vitest (unit + DB/RLS against real local Supabase), Playwright + axe-core (E2E, accessibility) |
| Storage | **Not used.** Documents are listed by *where they are kept*, never uploaded |

## Architecture

```
Browser ──(server actions / route handlers, user's session cookie)──► Next.js server
                                                                         │
                                       anon key + user JWT (RLS applies) ▼
                                                               Supabase PostgREST/Auth
                                                                         │
                                                   Postgres: RLS policies + SECURITY DEFINER
                                                   workflow functions + audit/notify triggers
```

* All reads/writes run **as the signed-in user**, so RLS decides access. The service-role key is
  used in exactly one place: deleting the auth account after `prepare_account_deletion` succeeds.
* State changes with rules beyond "can this role write this row" go through Postgres functions
  (`create_invitation`, `accept_invitation`, `record_permission`, `respond_to_task`,
  `complete_task`, `leave_circle`, `export_circle`, …) that re-check authorisation themselves.
* Triggers enforce invariants that must hold regardless of client: a task/appointment can only
  become *accepted* by the person asked; changing the assignee resets to *pending*; audit and
  notification rows are only written server-side; notification text never includes content.

## Delivered vertical slices

1. Schema, RLS, workflow functions → 40 DB tests (cross-circle, IDOR, role escalation, invitations,
   consent revocation, notification leakage, deletion, MFA enforcement, structural checks).
2. Library layer: validation, secret/clinical/safety detectors, UK time handling, rota conflicts → 43 unit tests.
3. UI: landing + scope, auth (sign-up/in, reset, MFA challenge), circle onboarding, consent,
   invitations/roles, dashboard, tasks, rota, appointments, updates, contacts, information,
   access history, leave/export/delete, account (prefs, MFA, export, delete), notifications,
   support, safety page, admin service health.
4. E2E: 6 Playwright journeys on a mobile viewport with axe WCAG 2.2 AA checks.

## Assumptions and unknowns (not invented)

* **Email delivery is not connected.** Invitations produce a one-time link the inviter copies and
  sends themselves; the UI says so. Auth emails (confirmation/reset) use Supabase's mailer, which
  in production needs an SMTP provider — a paid/external service requiring approval.
* **Prices**: the spec's £4.99–£7.99 "Plus" range is a proposal. No billing is built; the `plan`
  column only enforces free-tier limits (1 owned circle, 6 people).
* **Helpline numbers** on `/safety` were checked against public sources on 10 Dec 2026 and carry
  source links; they must be re-verified by a person before launch.
* **Legal**: privacy notice and terms are marked as drafts. Controller roles, lawful bases,
  Article 9 condition (if any), retention and processors need a UK data-protection specialist.

## Release gates (from spec) — current status

| Gate | Status |
|---|---|
| All acceptance tests pass in CI | Pass locally; CI workflow added, not yet run on GitHub |
| RLS and cross-account tests pass | Pass locally (40 DB tests) |
| No critical/high security findings | Internal review only; **independent review required** |
| Privacy notice, terms, retention, deletion reviewed | Deletion/export built; **legal review outstanding** |
| Accessibility audit + manual keyboard/screen-reader checks | Automated axe checks pass; **manual audit outstanding** |
| Backup restore, incident response, support tested | Procedures written; **not yet exercised** |
| Claims, sources, prices, integrations verified | Partially; see above |
| Limited pilot completed with rollback plan | **Not started** — see docs/PILOT_CHECKLIST.md |
