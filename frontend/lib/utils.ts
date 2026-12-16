export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export type ButtonVariant =
  | "primary"
  | "quiet"
  | "ghost"
  | "danger"
  | "danger-solid"
  | "dark"
  | "accent";

export type ButtonSize = "sm" | "md" | "lg";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-brand-600 text-white shadow-[0_6px_16px_rgba(0,106,85,0.2)] hover:bg-brand-700 hover:-translate-y-px hover:shadow-[0_8px_20px_rgba(0,106,85,0.26)]",
  quiet:
    "bg-white border border-slate-200 text-slate-700 hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700",
  ghost: "bg-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-800",
  danger: "bg-white border border-red-200 text-red-600 hover:bg-red-50",
  "danger-solid": "bg-red-600 text-white hover:bg-red-700",
  dark: "bg-brand-900 text-white hover:bg-brand-800 shadow-[0_10px_24px_rgba(13,59,49,0.18)]",
  accent: "bg-brand-accent text-brand-900 hover:brightness-95",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-xs rounded-lg gap-1.5",
  md: "h-11 px-4 text-sm rounded-xl gap-2",
  lg: "h-[52px] px-5 text-[15px] rounded-2xl gap-2",
};

export function buttonClass(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  extra?: string,
): string {
  return cn(
    "inline-flex select-none items-center justify-center font-semibold leading-tight transition duration-150 disabled:pointer-events-none disabled:opacity-45",
    VARIANTS[variant],
    SIZES[size],
    extra,
  );
}
