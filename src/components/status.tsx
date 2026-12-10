import { Badge } from "./ui";

/** Coverage is spelled out in words. Only "accepted" is ever shown as covered. */
export function AssignmentBadge({ status, name }: { status: string; name: string }) {
  switch (status) {
    case "accepted": return <Badge tone="good">Covered: {name} accepted</Badge>;
    case "pending": return <Badge tone="attention">Not covered yet: asked {name}, waiting for reply</Badge>;
    case "declined": return <Badge tone="bad">Not covered: {name} declined</Badge>;
    default: return <Badge tone="bad">Not covered: needs someone</Badge>;
  }
}

export function TaskStatusBadge({ status, dueAt }: { status: string; dueAt: string | null }) {
  if (status === "done") return <Badge tone="good">Done</Badge>;
  if (status === "cancelled") return <Badge>Cancelled</Badge>;
  if (dueAt && new Date(dueAt) < new Date()) return <Badge tone="bad">Overdue</Badge>;
  return <Badge>Open</Badge>;
}

export const CATEGORY_NAMES: Record<string, string> = {
  shopping: "Shopping", transport: "Transport", household: "Household", appointment_support: "Appointment support",
  social: "Social / company", admin: "Admin / phone calls", other: "Other",
};
