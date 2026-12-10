"use client";

/**
 * Leaves the site immediately and replaces this page in the browser history,
 * for anyone who needs to hide what they are looking at. Press Escape twice to trigger.
 */
import { useEffect } from "react";

const SAFE_URL = "https://www.bbc.co.uk/weather";

export function QuickExit() {
  useEffect(() => {
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const now = Date.now();
      if (now - last < 800) window.location.replace(SAFE_URL);
      last = now;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <a href={SAFE_URL} rel="noreferrer" onClick={(e) => { e.preventDefault(); window.location.replace(SAFE_URL); }}
      className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-black"
      title="Leave this site quickly (or press Escape twice)">
      Quick exit
    </a>
  );
}
