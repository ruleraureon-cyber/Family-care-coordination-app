# Data map

All data lives in one Supabase project (Postgres + Auth). No other processors are integrated.
Region, hosting provider contract and international-transfer position must be confirmed before
pilot (Supabase project region should be UK/EU; see docs/DEPLOYMENT.md).

Legend — **Sensitivity**: L low, M moderate (personal), H high (could reveal circumstances of a
vulnerable adult). No field is designed to hold special-category health data; free-text fields
could still receive it, so they are treated as H and mitigated (reminders, length limits, no
clinical fields, secret blocking).

| Table / store | What | Who writes | Who reads (enforced by RLS) | Sensitivity | Retention (proposed, to confirm) |
|---|---|---|---|---|---|
| `auth.users` | Email, password hash, MFA factors, sign-in metadata | User (Supabase Auth) | User; service role | M | Until account deletion |
| `profiles` | Display name | User | Self; people sharing an active circle | L | Until account deletion |
| `care_circles` | Circle name, recipient first name/nickname, owner, setup type, scope acknowledgement time, plan | `create_circle`; owner/recipient rename | Active members | M | Until circle deleted |
| `circle_members` | Who is in which circle, role, status, dates | Workflow functions only | Members (leads also see past members) | M | Until circle deleted / account deleted |
| `invitations` | Invitee email, role, SHA-256 of token, expiry, status | Workflow functions only | Leads (token hash never selectable) | M | Until circle deleted (proposal: purge 90 days after expiry) |
| `recipient_permissions` | Purpose, categories, roles, basis, review date, revocation | `record_permission` / `revoke_permission` | All members (transparency) | M | Life of circle (accountability) |
| `tasks`, `task_events` | Practical task, assignee, acceptance, completion, history | Leads; members via functions | Category + role + visibility gate; assignee | M–H (free text) | Until circle deleted |
| `appointments` | Title, time, place, official phone, transport, companion | Leads; companion via functions | Category + role + visibility gate | H (fact of appointment) | Until circle deleted |
| `updates`, `update_comments` | Short updates and replies | Authors (helpers) | Category + role + visibility gate | H (free text) | Until deleted by author (body erased, tombstone kept) |
| `contacts` | Names, relationship, phone, email, emergency flag | Leads | Category + role + visibility | M (third-party data) | Until deleted / circle deleted |
| `important_info` | Preferred contact, general access notes, document locations | Leads | Category + role + visibility (default coordinators) | M–H | Until deleted / circle deleted |
| `availability` | Day available / not, short note | Self | Members with tasks access; self | L | Proposal: purge after 90 days |
| `notification_prefs`, `notifications` | Preferences; generic notification text + link | Prefs: self. Notifications: triggers only | Self only | L | Proposal: purge read notifications after 90 days |
| `audit_events` | Actor, action, target type/id, minimal detail (no content) | Triggers/functions only | Leads of the circle; the actor for their own | M | Proposal: 2 years, then purge |
| `support_cases` | Category + message | User via `create_support_case` | User; platform admins via admin function | M–H | Proposal: 1 year after closure |
| `rate_limits` | Hashed-free keys `action:uuid`, counts | Functions only | Nobody (no policy) | L | 2 days (self-pruning) |
| `platform_admins`, `app_settings` | Admin user ids; MFA-required flag | Service role / migrations | Nobody directly | L | — |
| Browser | Supabase session cookies (httpOnly via @supabase/ssr) | — | — | M | Session |

## What is never collected

Diagnoses, symptoms, medication, NHS number, clinical notes, location/GPS, door/key-safe/alarm
codes, passwords, bank/card details (pattern-blocked in `src/lib/safety.ts` + Zod), date of birth,
full address of the recipient (not requested), analytics/advertising identifiers.

## Data flows out

* **Exports**: `export_my_data` (any user, own data) and `export_circle` (owner or recipient;
  MFA-gated when enabled). Both audited. Delivered as a JSON download with `Cache-Control: no-store`.
* **Invitation links**: shown once to the inviter, who sends them by their own means.
* Nothing is sent to third parties. No analytics, no LLM, no email/SMS integration in the MVP.

## Deletion

* **Author deletes an update/comment**: body set to NULL; tombstone row remains.
* **Leave circle / removed**: membership ended, open tasks/appointments released.
* **Delete circle** (owner or recipient, exact name confirmation): cascades all circle rows;
  an audit row keeps `circle_ref` for accountability.
* **Delete account**: re-authentication → `prepare_account_deletion` (blocks if owning a shared
  circle; erases authored update/comment text; releases tasks; deletes sole-member circles) →
  `auth.admin.deleteUser` (cascades profile, memberships, prefs, notifications, availability;
  nulls authorship elsewhere).
* **Backups** retain deleted data until they age out — state this in the privacy notice.
