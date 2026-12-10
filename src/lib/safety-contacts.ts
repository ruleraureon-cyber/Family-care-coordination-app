/**
 * Emergency and safeguarding signposting. Every entry has a source and the date it was
 * last checked. These MUST be re-verified by a person before launch and every 3 months
 * (see docs/PILOT_CHECKLIST.md). Opening hours are deliberately not stated because they
 * change; people are pointed to the organisation's own site.
 */
export const CONTACTS_LAST_CHECKED = "10 December 2026";

export type SafetyContact = { name: string; number?: string; when: string; source: string };

export const EMERGENCY: SafetyContact[] = [
  { name: "Emergency services (police, ambulance, fire)", number: "999", when: "Someone is in immediate danger, seriously ill or injured.", source: "https://www.nhs.uk/nhs-services/urgent-and-emergency-care-services/when-to-call-999/" },
  { name: "NHS 111", number: "111", when: "Urgent medical help or advice that is not an emergency. Also online at 111.nhs.uk.", source: "https://111.nhs.uk/" },
  { name: "Police non-emergency", number: "101", when: "Reporting a crime or concern that is not an emergency.", source: "https://www.police.uk/pu/contact-us/" },
];

export const SAFEGUARDING: SafetyContact[] = [
  { name: "Your local council's adult social care (safeguarding) team", when: "If you think an adult is being abused or neglected. Find your council on GOV.UK.", source: "https://www.gov.uk/find-local-council" },
  { name: "Report abuse of an older person (GOV.UK guidance)", when: "Official guidance on who to contact.", source: "https://www.gov.uk/report-abuse-of-older-person" },
  { name: "Hourglass (Safer Ageing) helpline", number: "0808 808 8141", when: "Free, confidential advice if you are worried about an older person being harmed.", source: "https://wearehourglass.org" },
  { name: "National Domestic Abuse Helpline (Refuge)", number: "0808 2000 247", when: "Free, confidential support for anyone experiencing domestic abuse, and worried friends and family.", source: "https://www.nationaldahelpline.org.uk" },
  { name: "Samaritans", number: "116 123", when: "If you or someone else is struggling to cope or having thoughts of suicide.", source: "https://www.samaritans.org" },
  { name: "Carers UK helpline", number: "0808 808 7777", when: "Information and advice for unpaid carers.", source: "https://www.carersuk.org/help-and-advice/helpline-and-other-support/" },
];
