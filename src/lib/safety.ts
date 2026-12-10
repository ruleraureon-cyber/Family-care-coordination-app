/**
 * Deterministic, reviewable text checks. No AI, no scoring, no risk assessment.
 *
 * - `findSecrets` blocks door codes, alarm codes, passwords and bank details from being saved.
 * - `findClinicalContent` gently warns when someone starts writing medical details,
 *   because CareCircle is not a clinical record.
 * - `needsSafetySignposting` shows emergency and safeguarding contacts when words
 *   suggesting danger or abuse appear. It never blocks, judges, or reports anyone.
 *
 * Word lists are versioned. Changes must be reviewed by the safeguarding lead (see docs/SAFEGUARDING.md).
 */
export const SAFETY_WORDLIST_VERSION = "2026-12-10.1";

const SECRET_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /\b(door|key ?safe|keysafe|lockbox|gate|alarm|entry|access|pin)\s*(code|number|no\.?|pin)?\s*(is|:|=|-)?\s*\d{3,}/i, reason: "a door, key-safe, alarm or PIN code" },
  { pattern: /\bpass\s?(word|code|phrase)\s*(is|:|=)/i, reason: "a password" },
  { pattern: /\b(sort\s?code|account\s?(number|no\.?))\b/i, reason: "bank details" },
  { pattern: /\b\d{2}[- ]\d{2}[- ]\d{2}\b.*\b\d{8}\b/, reason: "bank details" },
  { pattern: /\b(?:\d[ -]?){13,19}\b/, reason: "a card number" },
];

export function findSecrets(text: string | null | undefined): string | null {
  if (!text) return null;
  for (const { pattern, reason } of SECRET_PATTERNS) {
    if (pattern.test(text)) return reason;
  }
  return null;
}

const CLINICAL_WORDS = [
  "diagnos", "medication", "medicine", "dose", "dosage", "mg", "tablets", "prescription for",
  "symptom", "blood pressure", "dementia", "cancer", "chemo", "insulin", "nhs number",
];

export function findClinicalContent(text: string | null | undefined): boolean {
  if (!text) return false;
  const t = text.toLowerCase();
  return CLINICAL_WORDS.some((w) => (w === "mg" ? /\b\d+\s?mg\b/.test(t) : t.includes(w)));
}

const SAFETY_WORDS = [
  "abuse", "abusing", "abused", "hit me", "hits me", "hitting", "hurt me", "hurting me", "scared of",
  "afraid of", "threaten", "neglect", "taking her money", "taking his money", "taking my money",
  "stealing", "not safe", "unsafe", "in danger", "emergency", "suicid", "kill myself", "end my life",
  "fallen and", "can't get up", "cannot get up", "locked in", "won't let me", "controlling",
];

export function needsSafetySignposting(text: string | null | undefined): boolean {
  if (!text) return false;
  const t = text.toLowerCase();
  return SAFETY_WORDS.some((w) => t.includes(w));
}
