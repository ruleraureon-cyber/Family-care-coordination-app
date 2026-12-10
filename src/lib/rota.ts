import { londonDay } from "./format";

export type RotaItem = {
  id: string;
  kind: "task" | "appointment";
  title: string;
  at: string | null;
  personId: string | null;
  status: "unassigned" | "pending" | "accepted" | "declined";
};
export type Availability = { user_id: string; day: string; is_available: boolean };

/** Monday-start week containing `date` (London calendar), as YYYY-MM-DD strings. */
export function weekDays(anchor: string): string[] {
  const [y, m, d] = anchor.split("-").map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  const dow = (base.getUTCDay() + 6) % 7; // 0 = Monday
  return Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(y, m - 1, d - dow + i)).toISOString().slice(0, 10));
}

export function shiftWeek(anchor: string, weeks: number): string {
  const [y, m, d] = anchor.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + weeks * 7)).toISOString().slice(0, 10);
}

/** Only an accepted assignment counts as covered. */
export function isCovered(item: Pick<RotaItem, "status">): boolean {
  return item.status === "accepted";
}

export type Conflict = { itemId: string; reason: string };

/**
 * Flags: (1) someone is assigned on a day they marked unavailable; (2) one person has
 * two items within 90 minutes of each other on the same day.
 */
export function findConflicts(items: RotaItem[], availability: Availability[]): Conflict[] {
  const out: Conflict[] = [];
  const unavailable = new Set(availability.filter((a) => !a.is_available).map((a) => `${a.user_id}|${a.day}`));
  for (const item of items) {
    if (!item.personId || !item.at || item.status === "declined") continue;
    if (unavailable.has(`${item.personId}|${londonDay(item.at)}`)) {
      out.push({ itemId: item.id, reason: "The person asked has said they are not available that day" });
    }
  }
  const byPerson = new Map<string, RotaItem[]>();
  for (const item of items) {
    if (!item.personId || !item.at || item.status === "declined") continue;
    byPerson.set(item.personId, [...(byPerson.get(item.personId) ?? []), item]);
  }
  for (const list of byPerson.values()) {
    const sorted = [...list].sort((a, b) => a.at!.localeCompare(b.at!));
    for (let i = 1; i < sorted.length; i++) {
      const gap = new Date(sorted[i].at!).getTime() - new Date(sorted[i - 1].at!).getTime();
      if (gap < 90 * 60000) {
        out.push({ itemId: sorted[i].id, reason: "Overlaps with another item for the same person" });
      }
    }
  }
  return out;
}

export function groupByDay(items: RotaItem[], days: string[]): Record<string, RotaItem[]> {
  const out: Record<string, RotaItem[]> = Object.fromEntries(days.map((d) => [d, []]));
  for (const item of items) {
    if (!item.at) continue;
    const day = londonDay(item.at);
    if (out[day]) out[day].push(item);
  }
  for (const d of days) out[d].sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
  return out;
}
