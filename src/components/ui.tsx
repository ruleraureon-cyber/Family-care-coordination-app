import Link from "next/link";
import type { ReactNode, ComponentProps } from "react";

export function PageHeader({ title, intro, children }: { title: string; intro?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        {intro && <p className="mt-1 max-w-2xl text-slate-700">{intro}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Card({ children, className = "", ...rest }: ComponentProps<"section">) {
  return (
    <section className={`rounded-lg border border-slate-300 bg-white p-4 shadow-sm ${className}`} {...rest}>
      {children}
    </section>
  );
}

type Tone = "info" | "warning" | "danger" | "success";
const toneClass: Record<Tone, string> = {
  info: "border-sky-700 bg-sky-50 text-sky-950",
  warning: "border-amber-700 bg-amber-50 text-amber-950",
  danger: "border-red-700 bg-red-50 text-red-950",
  success: "border-emerald-700 bg-emerald-50 text-emerald-950",
};
const toneLabel: Record<Tone, string> = { info: "Note", warning: "Important", danger: "Warning", success: "Done" };

export function Alert({ tone = "info", title, children, role }: { tone?: Tone; title?: string; children: ReactNode; role?: "alert" | "status" }) {
  return (
    <div role={role} className={`rounded-md border-l-4 p-3 ${toneClass[tone]}`}>
      <p className="font-semibold">{title ?? toneLabel[tone]}</p>
      <div className="mt-1 text-sm leading-relaxed">{children}</div>
    </div>
  );
}

/** Status badge: always text, never colour alone. */
export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "attention" | "bad" }) {
  const cls = {
    neutral: "bg-slate-100 text-slate-800 border-slate-400",
    good: "bg-emerald-50 text-emerald-900 border-emerald-700",
    attention: "bg-amber-50 text-amber-900 border-amber-700",
    bad: "bg-red-50 text-red-900 border-red-700",
  }[tone];
  return <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

export const buttonClass = {
  primary: "inline-flex min-h-11 items-center justify-center rounded-md bg-teal-800 px-4 py-2 font-medium text-white hover:bg-teal-900 disabled:opacity-60",
  secondary: "inline-flex min-h-11 items-center justify-center rounded-md border border-slate-500 bg-white px-4 py-2 font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-60",
  danger: "inline-flex min-h-11 items-center justify-center rounded-md bg-red-800 px-4 py-2 font-medium text-white hover:bg-red-900 disabled:opacity-60",
  link: "underline text-teal-900 hover:text-teal-700",
};

export function ButtonLink({ href, children, variant = "primary" }: { href: string; children: ReactNode; variant?: "primary" | "secondary" }) {
  return <Link href={href} className={buttonClass[variant]}>{children}</Link>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-slate-400 p-4 text-slate-700">{children}</p>;
}

export function DefinitionList({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[12rem_1fr]">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="font-medium text-slate-700">{k}</dt>
          <dd className="text-slate-900">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
