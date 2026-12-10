"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function CircleNav({ base, links }: { base: string; links: [string, string][] }) {
  const path = usePathname();
  return (
    <nav aria-label="Circle sections" className="-mx-4 overflow-x-auto border-b border-slate-300 px-4">
      <ul className="flex gap-1">
        {links.map(([href, label]) => {
          const full = base + href;
          const current = href === "" ? path === base : path.startsWith(full);
          return (
            <li key={href}>
              <Link href={full} aria-current={current ? "page" : undefined}
                className={`inline-block whitespace-nowrap border-b-4 px-3 py-2 text-sm ${current ? "border-teal-800 font-semibold text-teal-950" : "border-transparent text-slate-800 hover:border-slate-400"}`}>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
