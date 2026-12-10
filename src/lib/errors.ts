/** Turns a database or auth error into a message that is safe and useful to show. */
export function friendlyError(error: unknown): string {
  const e = error as { code?: string; message?: string; hint?: string } | null;
  if (!e) return "Something went wrong. Please try again.";
  if (e.hint === "mfa_required") return "Please turn on two-step verification in your account settings, then sign in again to do this.";
  // Messages raised deliberately by our own database functions are written for users.
  if (e.code && ["P0001", "P0002", "23514", "42501"].includes(e.code) && e.message && !/permission denied|row-level security|violates/i.test(e.message)) {
    return e.message;
  }
  if (e.code === "42501" || /row-level security|permission denied/i.test(e.message ?? "")) {
    return "You don't have permission to do that. The care recipient may not have agreed to share this, or your role doesn't allow it.";
  }
  if (e.code === "23505") return "That already exists.";
  if (e.code === "23514" || e.code === "22001") return "Some of the information isn't valid. Please check and try again.";
  return "Something went wrong. Please try again.";
}
