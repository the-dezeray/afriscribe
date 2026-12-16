import { cn } from "@/lib/utils";

export function BrandMark({
  variant = "default",
  className,
}: {
  variant?: "default" | "onDark";
  className?: string;
}) {
  const bg = variant === "onDark" ? "#ffffff" : "#006a55";
  const bars = variant === "onDark" ? "#006a55" : "#ffffff";
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={cn("h-[34px] w-[34px] shrink-0", className)}
    >
      <rect width="64" height="64" rx="16" fill={bg} />
      <circle cx="48" cy="16" r="5" fill="#d3e868" />
      <g stroke={bars} strokeWidth="5" strokeLinecap="round">
        <path d="M14 28v8" />
        <path d="M23 21v22" />
        <path d="M32 25v14" />
        <path d="M41 17v30" />
      </g>
    </svg>
  );
}
