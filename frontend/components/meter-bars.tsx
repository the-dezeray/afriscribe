import { accuracyScore, accuracyWord, speedLabel, speedScore } from "@/lib/metrics";
import type { ModelSpec } from "@/lib/types";
import { cn } from "@/lib/utils";

function MeterRow({
  label,
  value,
  percent,
  kind,
  unmeasured,
  ariaLabel,
  compact = false,
}: {
  label: string;
  value: string;
  percent: number;
  kind: "speed" | "accuracy";
  unmeasured?: boolean;
  ariaLabel: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "grid items-center",
        compact
          ? "grid-cols-[46px_minmax(0,1fr)_auto] gap-1.5"
          : "grid-cols-[64px_minmax(0,1fr)_auto] gap-2.5",
      )}
    >
      <span className={cn("font-bold text-slate-500", compact ? "text-[10px] leading-none" : "text-[11px]")}>{label}</span>
      <span
        role="img"
        aria-label={ariaLabel}
        className={cn(
          "overflow-hidden rounded-full bg-[#e2ebe7]",
          compact ? "h-1" : "h-2",
          unmeasured &&
            "bg-[repeating-linear-gradient(135deg,#e2e8f0,#e2e8f0_5px,#f8fafc_5px,#f8fafc_10px)]",
        )}
      >
        {!unmeasured && (
          <span
            className={cn(
              "block h-full rounded-full transition-[width] duration-300",
              kind === "speed"
                ? "bg-gradient-to-r from-brand-600 to-[#1a8d76]"
                : "bg-gradient-to-r from-amber-500 to-amber-300",
            )}
            style={{ width: `${percent}%` }}
          />
        )}
      </span>
      <span
        className={cn(
          "whitespace-nowrap text-right font-bold leading-none text-slate-500",
          compact ? "text-[10px]" : "min-w-[66px] text-[11px]",
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function MeterBars({
  model,
  lang,
  className,
  compact = false,
  mini = false,
}: {
  model: ModelSpec;
  lang?: string | null;
  className?: string;
  compact?: boolean;
  mini?: boolean;
}) {
  const speedPct = Math.round(speedScore(model) * 100);
  const speedVal = speedLabel(model);
  const acc = accuracyScore(model, lang);
  const accVal = acc == null ? "Not measured" : accuracyWord(acc);
  const accPct = acc == null ? 0 : Math.max(8, Math.round(acc));

  return (
    <div
      className={cn(
        "flex flex-col",
        mini
          ? "gap-1"
          : compact
            ? "gap-1.5"
            : "gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5",
        className,
      )}
      aria-label="Speed and accuracy"
    >
      <MeterRow
        label="Speed"
        value={speedVal}
        percent={speedPct}
        kind="speed"
        ariaLabel={`Speed: ${speedVal}`}
        compact={mini || compact}
      />
      <MeterRow
        label="Accuracy"
        value={accVal}
        percent={accPct}
        kind="accuracy"
        unmeasured={acc == null}
        ariaLabel={`Accuracy: ${accVal}`}
        compact={mini || compact}
      />
    </div>
  );
}
