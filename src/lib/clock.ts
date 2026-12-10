/** Request-time clock for server components (pages are rendered per request). */
export function nowMs(): number {
  return Date.now();
}
export function daysFromNowIso(days: number): string {
  return new Date(nowMs() + days * 864e5).toISOString();
}
