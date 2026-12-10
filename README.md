# CareCircle

A private, mobile-first web app that helps family members coordinate **practical, non-clinical**
support for an adult — shopping, lifts, household jobs, appointment logistics — with the person
being supported in control of what is shared.

> **CareCircle is not** a medical record, care provider, monitoring service or emergency service.
> It is not monitored and cannot send help. It makes no decisions about capacity, legal authority,
> safeguarding risk or clinical urgency.

**Status:** working MVP, tested locally. **Not launch-ready** — see
[IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md#release-gates-from-spec--current-status) and
[docs/PILOT_CHECKLIST.md](docs/PILOT_CHECKLIST.md). Nothing has been deployed.

## Features
* Circle onboarding with scope acknowledgement and "who is this for" guidance
* Recipient-led sharing permissions (purpose, categories, roles, basis, review date, withdrawal)
* Email-bound, single-use, expiring, revocable invitations (link shown once; email sending not connected)
* Roles: care recipient, owner, coordinator, member, read-only helper
* Tasks with accept/decline, volunteering, recurrence, completion notes and full history — a task is only "covered" once accepted
* Weekly rota with availability and conflict flags
* Appointments with transport and companion acceptance (no clinical fields)
* Family updates and replies with per-post visibility, author correction/deletion
* Important contacts and a document-location checklist (codes/passwords/bank details are refused)
* Discreet in-app notifications, access/change history, quick exit, safety & safeguarding page
* Leave circle, transfer ownership, delete circle, export circle, export my data, delete account
* TOTP two-step verification; optional server-side enforcement for sensitive actions
* Admin service-health dashboard (aggregates only) and support requests

## Quick start (local)
Requires Node 22 and Docker.
```bash
npm ci
npm run db:start          # starts local Supabase and writes .env.local
npm run dev               # http://localhost:3000
npm run seed:demo         # optional: fictional demo circle (priya@/sam@/jo@demo.carecircle.test)
```

## Tests
```bash
npm test                  # unit (Vitest)
npm run test:db           # RLS/permission/security tests against local Supabase
npm run build && npm run test:e2e   # Playwright E2E + axe accessibility
npm run test:all          # everything
```
Latest local results: 43 unit, 40 DB, 6 E2E — all passing. Details in [ACCEPTANCE_TESTS.md](ACCEPTANCE_TESTS.md).

## Documentation
| Document | Purpose |
|---|---|
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) | Scope, architecture, assumptions, release-gate status |
| [DATA_MAP.md](DATA_MAP.md) | Every data item, who reads/writes it, retention, deletion |
| [THREAT_MODEL.md](THREAT_MODEL.md) | Threats, mitigations, tests, residual risks |
| [ACCEPTANCE_TESTS.md](ACCEPTANCE_TESTS.md) | Spec acceptance criteria → automated tests |
| [docs/PERMISSION_MATRIX.md](docs/PERMISSION_MATRIX.md) | Role × data/action matrix |
| [docs/CONSENT_MODEL.md](docs/CONSENT_MODEL.md) | Recipient-led permission rules |
| [docs/SAFEGUARDING.md](docs/SAFEGUARDING.md) | Signposting workflow and support protocol |
| [docs/PILOT_CHECKLIST.md](docs/PILOT_CHECKLIST.md) | Required steps before real families |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Exact deployment, release and rollback steps |
| [docs/INCIDENT_RESPONSE.md](docs/INCIDENT_RESPONSE.md) | Breach response, backup/restore, break-glass |
| [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) | What is not built or only partial |

## Project layout
```
supabase/migrations/   schema, RLS policies, workflow functions, triggers
src/app/               Next.js routes (pages, server actions, export routes)
src/components/        accessible form/UI components
src/lib/               validation, safety detectors, time, rota logic, Supabase clients
tests/db/              RLS and security tests (real Supabase)
tests/e2e/             Playwright journeys with axe checks
scripts/               local env + demo seed
```
