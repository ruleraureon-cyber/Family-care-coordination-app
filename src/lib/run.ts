import "server-only";
import { z } from "zod";
import type { ActionResult } from "./action";
import { friendlyError } from "./errors";
import { fieldErrors } from "./validation";

export const uuid = z.uuid();

/** Parses form data with a schema and returns form errors in a consistent shape. */
export function parseForm<T extends z.ZodTypeAny>(schema: T, formData: FormData, arrays: string[] = []):
  { ok: true; data: z.infer<T> } | { ok: false; result: ActionResult } {
  const raw: Record<string, unknown> = {};
  for (const key of new Set(formData.keys())) {
    if (key.startsWith("$ACTION")) continue;
    raw[key] = arrays.includes(key) ? formData.getAll(key) : formData.get(key);
  }
  for (const a of arrays) if (!(a in raw)) raw[a] = [];
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false, result: { ok: false, errors: fieldErrors(parsed.error), message: "Please check the highlighted fields." } };
  return { ok: true, data: parsed.data };
}

export function idFrom(formData: FormData, key: string): string | null {
  const v = uuid.safeParse(formData.get(key));
  return v.success ? v.data : null;
}

export function dbError(error: unknown): ActionResult {
  return { ok: false, message: friendlyError(error) };
}

export const badRequest: ActionResult = { ok: false, message: "That request wasn't valid. Please reload the page and try again." };
