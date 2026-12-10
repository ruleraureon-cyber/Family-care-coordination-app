# Consent and permission model

**Principle:** the care recipient's informed wishes decide what is shared. Creating a circle
does not give anyone authority over another adult. CareCircle records decisions; it never makes
them.

> This is a product design, not legal advice. Whether consent is the right Article 6 / Article 9
> basis for any processing, and the controller relationship between family members and
> CareCircle, must be confirmed by a UK data-protection specialist (see DPIA in the pilot checklist).

## Record (`recipient_permissions`)

| Field | Meaning |
|---|---|
| `purpose` | Plain-English reason, e.g. "So the family can share out shopping and lifts" |
| `data_categories` | tasks, appointments, updates, contacts, important_info |
| `shared_with_roles` | coordinator, member, readonly (never "recipient": they always see everything) |
| `basis` | `recipient_in_app` · `recipient_agreed_in_person` (owner records) · `legal_authority_stated` (owner states they hold a registered health-and-welfare LPA or deputyship — **not verified**) |
| `granted_by`, `granted_at` | Who recorded it and when |
| `review_by` | Mandatory, ≤ 12 months; overdue records are flagged to leads |
| `revoked_at`, `revoked_by` | Withdrawal; access stops immediately |

## Rules (enforced in `record_permission` / `revoke_permission` and RLS)

1. Until a permission exists, **nobody except the recipient** sees or creates content in a category — including the owner.
2. While the recipient has **not** joined, only the owner may record permissions, must choose a basis other than in-app, and must tick an attestation that the statement is true and that CareCircle does not check authority or capacity.
3. Once the recipient **has joined**, only they can grant new permissions. The owner can still **withdraw** (narrowing is always allowed).
4. Withdrawal never requires two-step verification and takes effect on the next request.
5. Every grant/withdrawal is audited and notifies leads (discreetly). All members can read the records.
6. Overdue reviews do **not** silently cut access (to avoid sudden disruption to practical help); they are flagged on the dashboard and Sharing page and counted on the admin dashboard.

## Capacity and authority

The app never assesses capacity or decides who has authority. Onboarding and the Sharing page
explain that being a relative is not authority, and direct people to the GP/social worker/solicitor
and GOV.UK pages on LPAs and deputies. Inviting the recipient to hold their own account is
encouraged so they can control sharing directly.
