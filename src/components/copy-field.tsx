"use client";
import { useState } from "react";

export function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <label className="block font-medium" htmlFor="copy-value">{label}</label>
      <div className="mt-1 flex gap-2">
        <input id="copy-value" readOnly value={value} className="w-full rounded-md border border-slate-500 px-3 py-2 font-mono text-sm" onFocus={(e) => e.target.select()} />
        <button type="button" className="min-h-11 rounded-md border border-slate-500 px-3"
          onClick={async () => { await navigator.clipboard.writeText(value); setCopied(true); }}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
