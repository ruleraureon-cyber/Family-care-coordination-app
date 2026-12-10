# Pilot checklist

Do **not** pilot with real families until every item marked **Required** is done and signed off.

## Before any real data (Required)
- [ ] Appoint data-protection lead and safeguarding lead.
- [ ] DPIA completed (special-category risk, vulnerable adults, coercion, free text).
- [ ] UK data-protection specialist advice on: controller/processor roles (incl. family members), Article 6 basis per purpose, Article 9 condition if any health data is processed, retention periods, international transfers.
- [ ] Privacy notice and terms finalised (replace drafts at `/privacy`, `/terms`); ICO registration/fee checked.
- [ ] Processor agreements: Supabase (and hosting, SMTP provider). Project region UK/EU confirmed.
- [ ] Independent security review / penetration test; no critical/high findings open.
- [ ] Manual accessibility audit (keyboard, NVDA, VoiceOver, zoom, contrast) to WCAG 2.2 AA.
- [ ] Re-verify every number and link on `/safety`; update `CONTACTS_LAST_CHECKED`.
- [ ] Safeguarding protocol (docs/SAFEGUARDING.md) agreed; support staff trained.
- [ ] Backup restore tested from a real backup into a scratch project (docs/INCIDENT_RESPONSE.md).
- [ ] Breach response rehearsed (tabletop), including 72-hour ICO assessment.
- [ ] `mfa_required_for_coordinators = true` in production.
- [ ] CI green on the release commit.

## Research and validation (spec §10)
- [ ] Interview 15 family carers and 5 carers' organisations (task coordination only).
- [ ] Usability sessions on the dummy-data prototype (`npm run seed:demo`).
- [ ] Threat-model walkthrough with a domestic-abuse / safeguarding practitioner.

## Running the pilot
- [ ] 5–10 consenting families; written participant information and consent, including right to withdraw.
- [ ] Non-clinical tasks only; remind participants at onboarding.
- [ ] Named contact for participants; support response target stated.
- [ ] Weekly review of: task completion, confusion points, notification burden, consent withdrawals, leave/removal events, support and safety cases (aggregate only).
- [ ] Rollback plan: feature flags not needed (single release); rollback = redeploy previous build + forward-only DB fix; pilot can be paused by disabling sign-ups in Supabase Auth.
- [ ] Exit: offer participants export + deletion at the end.

## Expansion gate
- [ ] Independent security and data-protection review of pilot findings before opening sign-ups.
- [ ] Any move toward care delivery, clinical records, monitoring or regulated activity requires advice on CQC scope, medical-device rules, NHS DCB0129/0160 and procurement first.
