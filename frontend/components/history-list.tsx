"use client";

import { Copy, FileText, Languages } from "lucide-react";
import { formatSeconds, formatWhen } from "@/lib/format";
import type { HistoryEntry } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "./providers";

export function HistoryList({
  items,
  className,
}: {
  items: HistoryEntry[];
  className?: string;
}) {
  const { languageLabel, copyHistoryItem } = useApp();
  return (
    <div className={cn("flex flex-col", className)}>
      {items.map((item, index) => {
        const isTranslate = item.type === "translate";
        const title = isTranslate
          ? `Translation · ${languageLabel(item.src)} → ${languageLabel(item.tgt)}`
          : `Transcript · ${languageLabel(item.lang)}`;
        const metaParts = [item.modelName || item.modelId, formatWhen(item.at)];
        if (!isTranslate && Number.isFinite(item.duration) && (item.duration as number) > 0) {
          metaParts.splice(1, 0, formatSeconds(item.duration));
        }
        return (
          <div
            key={item.id}
            className={cn(
              "flex items-start gap-3 rounded-2xl p-3.5 transition hover:bg-slate-50",
              index > 0 && "rounded-t-none border-t border-slate-100",
            )}
          >
            <span
              className={cn(
                "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
                isTranslate ? "bg-amber-50 text-amber-600" : "bg-brand-100 text-brand-600",
              )}
            >
              {isTranslate ? <Languages className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-bold text-slate-800">{title}</p>
              <p className="mt-0.5 truncate text-xs text-slate-400">
                {metaParts.filter(Boolean).join(" · ")}
              </p>
              <p className="mt-1.5 truncate text-[13px] text-slate-500">
                {item.snippet || item.text || ""}
              </p>
            </div>
            <button
              type="button"
              aria-label="Copy text"
              title="Copy text"
              onClick={() => void copyHistoryItem(item.id)}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
