# Acceptance tests

Maps each acceptance criterion in the spec (§11) to automated tests. Results below are from the
local run on 10 Dec 2026 (Supabase local stack, production `next build`).

| Suite | Command | Result |
|---|---|---|
| Unit | `npm test` | **43 passed** |
| DB / RLS / permissions (real Supabase) | `npm run test:db` | **40 passed** |
| End-to-end + accessibility (Playwright, Pixel 7 viewport, axe WCAG 2.2 AA) | `npm run test:e2e` | **6 passed** |
| Lint / typecheck / build | `npm run lint && npm run typecheck && npm run build` | clean |

## Criteria → tests

| # | Criterion | Automated evidence |
|---|---|---|
| 1 | Care recipient's preferences and permissions are visible and changeable | `rls.test.ts` › recipient-led permissions (all 4); E2E `workflows` › withdrawing a permission removes a member's access immediately; Sharing page visible to all members |
| 2 | No member can access data outside their role scope | `rls.test.ts` › cross-circle isolation and IDOR (7 tests); › roles (coordinators-only hidden, read-only sees nothing unshared, members can't create/edit/delete, no role escalation, exports restricted); E2E member 404 on history/tasks |
| 3 | Invitations expire and can be revoked | `rls.test.ts` › invitations (single-use, email-bound, revocable, expiry, token hash hidden, validity limits); E2E invite journey |
| 4 | Every access / permission change is logged | `rls.test.ts` › audit trail (circle_created, permission_granted, invitation_* , viewed dedupe, tamper-proof); deletion audit test; E2E history shows "added a contact", "viewed contacts", "joined via invitation" |
| 5 | Unaccepted tasks are never shown as covered | `rls.test.ts` › tasks are covered only when the assignee accepts; recurring tasks create unaccepted requests; removed members' tasks released; `rota.test.ts` › coverage; E2E "Not covered yet: asked Sam…" → "Covered: Sam accepted" → after leaving "Not covered: needs someone" |
| 6 | No medication, diagnosis, triage or clinical recommendation feature | `structure.test.ts` › no clinical columns; `validation.test.ts` › no diagnosis field; code has no such feature (review) |
| 7 | No emergency monitoring or response is implied | E2E public pages: "not an emergency or monitoring service", safety page "not monitored… cannot send help"; contacts page warning (E2E) |
| 8 | Notifications are discreet by default | `rls.test.ts` › notifications (generic text, no content, private, unforgeable, coordinator-only posts don't notify members); E2E notifications page + "Discreet mode" checked by default |
| 9 | User can leave a circle and request data export/deletion | `rls.test.ts` › leaving and deletion (4 tests); E2E member leaves; owner downloads circle export; account export + deletion with re-authentication |
| 10 | Safeguarding/emergency disclosures trigger a clear, reviewed signposting workflow — not AI | `safety.test.ts` › needsSafetySignposting; E2E: typing "scared of" shows "call 999" signposting without blocking; support category "safety_signposting" flagged in admin; see docs/SAFEGUARDING.md |

## Additional security tests (spec §12)

| Requested | Evidence |
|---|---|
| Cross-circle access | IDOR suite |
| Role escalation | "no role escalation" |
| Revoked invitations | invitations suite |
| Revoked consent | recipient-led permissions + E2E |
| Account deletion | "account deletion erases authored content…" + E2E |
| Notification leakage | notifications suite |
| Insecure direct object references | update/delete by id, workflow functions with foreign ids, page 404s |
| MFA | `structure.test.ts` › two-step verification enforcement |
| Rate limits | support rate-limit test |
| Open redirect | `auth.test.ts` |
| Every table has RLS; definer functions pin search_path; anon can't execute functions | `structure.test.ts` |

## Manual checks still required before pilot
* Keyboard-only walkthrough of every screen; NVDA + VoiceOver walkthrough; 200%/400% zoom; Windows high contrast.
* MFA enrolment and challenge with a real authenticator app (not automated: requires TOTP secret handling).
* Password reset and email confirmation with the production SMTP provider.
* Re-verify every number and link on `/safety`.
