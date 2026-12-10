# Safeguarding and emergency signposting plan

CareCircle is **not monitored** and cannot send help. It does not assess risk, capacity, neglect,
medication safety or clinical urgency, and uses no AI for any of this.

## In-product signposting (deterministic)

| Where | What happens |
|---|---|
| Header on every page | "Safety & emergencies" link and **Quick exit** (button, or Escape twice; replaces history entry) |
| Footer on every page | "Not monitored… call 999… NHS 111" |
| `/safety` | 999 / 111 / 101; local council adult safeguarding (via GOV.UK finder); GOV.UK older-person abuse guidance; Hourglass; National Domestic Abuse Helpline; Samaritans; Carers UK. Each has a source link and "last checked" date. Coercion guidance: leave, remove, withdraw, discreet notifications, no location tracking. Capacity/authority guidance. |
| Any free-text box (updates, comments, task details, notes, support) | If text matches the reviewed word list (`SAFETY_WORDS`, version `SAFETY_WORDLIST_VERSION` in `src/lib/safety.ts`), a panel appears: "If anyone is in danger right now, call 999. CareCircle is not monitored… See who to contact". Nothing is blocked, scored, stored differently or reported. |
| Contacts page | "Emergency contacts are not monitored — CareCircle will never call anyone" |
| Support form | Category "I'm worried about safety or being pressured"; banner says not for emergencies |

## Support team protocol for safety-related support cases

1. Cases with category `safety_signposting` are counted separately on the admin dashboard; check at least every working day.
2. Reply with signposting only (999 if immediate danger; council adult safeguarding; relevant helpline from `/safety`). Do not investigate, assess or promise outcomes.
3. Never contact other circle members about the request, and never reveal that it was made.
4. If the message indicates **immediate risk to life** and contains enough to identify a location, follow the escalation decision tree agreed with the safeguarding lead (call 999 is a decision for a trained person; document the reason).
5. Record actions in the case (status) and in the safeguarding log kept outside the product.
6. Staff handling these cases must complete safeguarding adults training (Level 1 minimum) before pilot.

## Governance

* Named safeguarding lead (to be appointed before pilot).
* Word list and `/safety` contacts reviewed every 3 months and on any incident; changes recorded in git history with reviewer sign-off.
* Any proposal to add automated detection, scoring or AI must go through safeguarding and DPIA review first.
