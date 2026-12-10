import { z } from "zod";
import { findSecrets } from "./safety";
import { localInputToIso } from "./format";

const optionalText = (max: number) =>
  z.string().trim().max(max, `Please keep this under ${max} characters`).transform((v) => (v === "" ? null : v)).nullable().optional();

const noSecrets = (field: string) => (v: string | null | undefined, ctx: z.RefinementCtx) => {
  const reason = findSecrets(v);
  if (reason) {
    ctx.addIssue({ code: "custom", message: `${field} looks like it contains ${reason}. Please don't store codes, passwords or bank details in CareCircle.` });
  }
};

const checkbox = z.union([z.literal("on"), z.literal("true"), z.literal(""), z.null(), z.undefined()]).transform((v) => v === "on" || v === "true");
const localDateTime = z.string().trim().transform((v, ctx) => {
  if (v === "") return null;
  const iso = localInputToIso(v);
  if (!iso) ctx.addIssue({ code: "custom", message: "Please enter a valid date and time" });
  return iso;
});
const uuidOrEmpty = z.string().trim().transform((v) => (v === "" ? null : v)).pipe(z.uuid().nullable());

export const visibility = z.enum(["circle", "coordinators"]);
export const roles = ["coordinator", "member", "readonly"] as const;
export const categories = ["tasks", "appointments", "updates", "contacts", "important_info"] as const;

export const createCircleSchema = z.object({
  name: z.string().trim().min(1, "Please give the circle a name").max(80),
  recipientName: z.string().trim().min(1, "Please enter a first name or nickname").max(80),
  setupFor: z.enum(["self", "someone_else"]),
  scopeAcknowledged: checkbox.refine((v) => v, "Please confirm you understand what CareCircle is for"),
});

export const taskSchema = z.object({
  title: z.string().trim().min(1, "Please add a short title").max(120).superRefine(noSecrets("The title")),
  category: z.enum(["shopping", "transport", "household", "appointment_support", "social", "admin", "other"]),
  description: optionalText(1000).superRefine(noSecrets("The description")),
  location: optionalText(200).superRefine(noSecrets("The location")),
  dueAt: localDateTime,
  assigneeId: uuidOrEmpty,
  recurrence: z.enum(["none", "daily", "weekly", "fortnightly", "monthly"]),
  visibility,
}).refine((t) => t.recurrence === "none" || t.dueAt, { message: "Repeating tasks need a date", path: ["dueAt"] });

export const appointmentSchema = z.object({
  title: z.string().trim().min(1, "Please add a short title, e.g. 'Optician'").max(120).superRefine(noSecrets("The title")),
  startsAt: localDateTime.refine((v) => v !== null, "Please choose a date and time"),
  endsAt: localDateTime,
  location: optionalText(200),
  officialContactPhone: optionalText(40).refine((v) => !v || /^[0-9+()\s-]{5,40}$/.test(v), "Please enter a phone number using digits"),
  transportNeeded: checkbox,
  transportNotes: optionalText(300).superRefine(noSecrets("Transport notes")),
  companionId: uuidOrEmpty,
  organisationalNotes: optionalText(500).superRefine(noSecrets("Notes")),
  visibility,
}).refine((a) => !a.endsAt || !a.startsAt || a.endsAt > a.startsAt, { message: "The end must be after the start", path: ["endsAt"] });

export const updateSchema = z.object({
  body: z.string().trim().min(1, "Please write something").max(2000).superRefine(noSecrets("Your update")),
  visibility,
});
export const commentSchema = z.object({
  body: z.string().trim().min(1, "Please write something").max(1000).superRefine(noSecrets("Your comment")),
});

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Please enter a name").max(120),
  relationship: optionalText(120),
  phone: optionalText(40).refine((v) => !v || /^[0-9+()\s-]{5,40}$/.test(v), "Please enter a phone number using digits"),
  email: optionalText(254).refine((v) => !v || z.email().safeParse(v).success, "Please enter a valid email"),
  notes: optionalText(300).superRefine(noSecrets("Notes")),
  isEmergencyContact: checkbox,
  visibility,
});

export const infoSchema = z.object({
  kind: z.enum(["preferred_contact", "access_note", "document_reference", "other"]),
  label: z.string().trim().min(1, "Please add a label").max(120).superRefine(noSecrets("The label")),
  body: optionalText(500).superRefine(noSecrets("The details")),
  visibility,
});

export const inviteSchema = z.object({
  email: z.email("Please enter a valid email address").trim().toLowerCase().max(254),
  role: z.enum(["recipient", ...roles]),
  validDays: z.coerce.number().int().min(1).max(14),
});

export const permissionSchema = z.object({
  purpose: z.string().trim().min(3, "Please describe the purpose").max(300),
  categories: z.array(z.enum(categories)).min(1, "Choose at least one type of information"),
  roles: z.array(z.enum(roles)).min(1, "Choose at least one group of people"),
  basis: z.enum(["recipient_in_app", "recipient_agreed_in_person", "legal_authority_stated"]),
  reviewBy: z.iso.date("Please choose a review date"),
  attested: checkbox,
  notes: optionalText(500),
});

export const supportSchema = z.object({
  category: z.enum(["account", "access", "privacy", "safety_signposting", "other"]),
  message: z.string().trim().min(5, "Please tell us a little more").max(1000).superRefine(noSecrets("Your message")),
});

export const availabilitySchema = z.object({
  day: z.iso.date(),
  isAvailable: z.enum(["yes", "no"]).transform((v) => v === "yes"),
  note: optionalText(120),
});

export const profileSchema = z.object({ displayName: z.string().trim().min(1, "Please enter a name").max(80) });

export const notificationPrefsSchema = z.object({
  discreet: checkbox,
  notifyTaskRequests: checkbox,
  notifyUpdates: checkbox,
  notifyCircleChanges: checkbox,
});

export const signUpSchema = z.object({
  displayName: z.string().trim().min(1, "Please enter your name").max(80),
  email: z.email("Please enter a valid email address").trim().toLowerCase(),
  password: z.string().min(10, "Use at least 10 characters").max(72),
  terms: checkbox.refine((v) => v, "Please agree to the terms and privacy notice to continue"),
});

/** Flattens Zod issues to a field -> message map for forms. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
