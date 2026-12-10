export type ActionResult = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string>;
  /** Optional data returned to the client, e.g. a one-time invitation link. */
  data?: Record<string, string>;
};
export const initialResult: ActionResult = { ok: false };
