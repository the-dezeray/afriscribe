"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { buttonClass } from "@/lib/utils";
import { useApp } from "./providers";

export function ResultCard({
  title,
  text,
  badge,
  meta,
}: {
  title: string;
  text: string;
  badge?: string;
  meta?: string;
}) {
  const { toast } = useApp();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast("Copied to clipboard.", "success");
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1400);
    } catch {
      toast("Could not copy automatically. Select the text and copy it manually.", "error");
    }
  };

  return (
    <article className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 className="text-[15px] font-extrabold text-slate-800">{title}</h3>
          {badge && (
            <span className="inline-block whitespace-nowrap rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-500">
              {badge}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void copy()}
          disabled={!text}
          className={buttonClass("quiet", "sm")}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-700">
        {text || "No speech detected."}
      </p>

      {meta && <p className="mt-2.5 break-words text-[11px] text-slate-400">{meta}</p>}
    </article>
  );
}
