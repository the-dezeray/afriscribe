import { Check } from "lucide-react";
import type { Language } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Flag } from "./flag";

export function CountryCard({
  entry,
  selected,
  onClick,
  large = false,
}: {
  entry: Language;
  selected: boolean;
  onClick: () => void;
  large?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "group relative flex w-full items-center gap-3 rounded-2xl border-2 bg-white text-left transition duration-150",
        large ? "p-4" : "p-3.5",
        selected
          ? "border-brand-600 bg-[#f4f9f2] shadow-[0_0_0_3px_rgba(0,106,85,0.1)]"
          : "border-slate-100 hover:-translate-y-px hover:border-brand-200 hover:bg-brand-50",
      )}
    >
      <Flag code={entry.country_code} size={large ? "lg" : "md"} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-extrabold leading-tight text-slate-800">
          {entry.country || entry.label}
        </span>
        <span className="block text-xs text-slate-500">
          {entry.country ? entry.label : entry.code}
        </span>
        <span className="mt-1 block text-[11px] font-bold text-brand-600">
          {Number.isFinite(entry.model_count)
            ? `${entry.model_count} model${entry.model_count === 1 ? "" : "s"} available`
            : "Language"}
        </span>
      </span>
      <span
        className={cn(
          "grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition",
          selected
            ? "border-brand-600 bg-brand-600 text-white"
            : "border-slate-200 bg-white text-transparent",
        )}
      >
        <Check className="h-3.5 w-3.5" strokeWidth={3} />
      </span>
    </button>
  );
}
