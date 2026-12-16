import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon,
  title,
  text,
  action,
  compact = false,
  className,
}: {
  icon: ReactNode;
  title: string;
  text?: string;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-1.5 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 text-center",
        compact ? "px-4 py-5" : "px-5 py-8",
        className,
      )}
    >
      <span className="mb-1 grid h-10 w-10 place-items-center rounded-xl bg-brand-100 text-brand-600">
        {icon}
      </span>
      <p className="text-sm font-extrabold text-slate-700">{title}</p>
      {text && <p className="max-w-[42ch] text-xs text-slate-500">{text}</p>}
      {action && <div className="mt-2.5">{action}</div>}
    </div>
  );
}
