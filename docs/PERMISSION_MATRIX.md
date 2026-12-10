# Role–permission matrix

Enforced in Postgres (RLS policies + workflow functions). The UI mirrors it for usability only.

Roles: **R** care recipient · **O** owner (always also R or C) · **C** coordinator · **M** member · **RO** read-only helper · **X** non-member / former member · **A** platform admin.

"Shared" = an un-revoked permission record covers that data category **for that role**.
The recipient always sees their whole circle. "Coord-only" rows are visible to R and C (and to
the person asked, for tasks/appointments).

## Reading

| Data | R | C | M | RO | X | A |
|---|---|---|---|---|---|---|
| Circle name, member list, permission records | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |
| Past members, invitations | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Tasks / rota / availability | ✓ | if shared | if shared (not coord-only, unless asked) | if shared (not coord-only) | ✗ | ✗ |
| Appointments | ✓ | if shared | if shared (same rule) | if shared | ✗ | ✗ |
| Updates & comments | ✓ | if shared | if shared, not coord-only (own always) | if shared, not coord-only | ✗ | ✗ |
| Contacts | ✓ | if shared | if shared, not coord-only | if shared, not coord-only | ✗ | ✗ |
| Important information | ✓ | if shared | if shared, not coord-only | if shared, not coord-only | ✗ | ✗ |
| Access history (audit) | ✓ | ✓ | own actions only | own actions only | own past actions | ✗ (aggregates only) |
| Notifications, prefs, support cases | own | own | own | own | own | support cases via admin function |
| Service health (aggregates) | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ |

## Writing / actions

| Action | R | O | C | M | RO | Notes |
|---|---|---|---|---|---|---|
| Create circle | — | — | — | — | — | any signed-in user (free: 1 owned) |
| Rename circle | ✓ | ✓ | ✗ | ✗ | ✗ | |
| Grant permission | ✓ | ✓ only if R has not joined (basis + attestation) | ✗ | ✗ | ✗ | MFA if required |
| Withdraw permission | ✓ | ✓ | ✗ | ✗ | ✗ | never MFA-gated |
| Invite member / read-only | ✓ | ✓ | ✓ | ✗ | ✗ | MFA if required; rate-limited |
| Invite coordinator | ✓ | ✓ | ✗ | ✗ | ✗ | |
| Invite care recipient | ✗ | ✓ (once) | ✗ | ✗ | ✗ | |
| Withdraw invitation | ✓ | ✓ | ✓ | ✗ | ✗ | |
| Change role | ✓ | ✓ | ✗ | ✗ | ✗ | can't create/alter recipient; owner stays coordinator |
| Remove person | anyone (removing owner transfers ownership to R) | anyone except R | M, RO only | ✗ | ✗ | |
| Transfer ownership | ✗ | ✓ to R or C | ✗ | ✗ | ✗ | |
| Leave circle | ✓ | after handover (or if alone) | ✓ | ✓ | ✓ | never MFA-gated |
| Delete circle | ✓ | ✓ | ✗ | ✗ | ✗ | exact-name confirmation |
| Export whole circle | ✓ | ✓ | ✗ | ✗ | ✗ | audited |
| Create/edit/delete tasks, appointments, contacts, info | if category shared (R always) | same | if shared | ✗ | ✗ | |
| Accept/decline own task/appointment | ✓ | ✓ | ✓ | ✓ | n/a (can't be asked) | only the person asked |
| Volunteer for unassigned/declined | ✓ | ✓ | ✓ | ✓ | ✗ | |
| Mark task done | assignee or editor | | | assignee | ✗ | |
| Post update / comment | if shared | | if shared | if shared | ✗ | |
| Edit/delete own update/comment | ✓ | ✓ | ✓ | ✓ | n/a | author only |
| Set own availability | ✓ | ✓ | ✓ | ✓ | ✗ | |
| Export own data / delete own account | ✓ | ✓ (after handover) | ✓ | ✓ | ✓ | re-auth for deletion |
