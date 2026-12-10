const TZ = "Europe/London";

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "No date set";
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
}

/** Converts a value from <input type="datetime-local"> (UK local time) to ISO UTC. */
export function localInputToIso(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  // Find the UTC instant whose London wall-clock time equals the input.
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const offset = londonOffsetMinutes(new Date(guess));
  return new Date(guess - offset * 60000).toISOString();
}

/** ISO UTC -> value for <input type="datetime-local"> in UK local time. */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const local = new Date(d.getTime() + londonOffsetMinutes(d) * 60000);
  return local.toISOString().slice(0, 16);
}

export function londonOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, timeZoneName: "shortOffset" }).formatToParts(at);
  const name = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = /GMT([+-]\d+)?(?::(\d+))?/.exec(name);
  if (!m || !m[1]) return 0;
  const sign = m[1].startsWith("-") ? -1 : 1;
  return sign * (Math.abs(parseInt(m[1], 10)) * 60 + (m[2] ? parseInt(m[2], 10) : 0));
}

/** London calendar date (YYYY-MM-DD) of an instant. */
export function londonDay(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
