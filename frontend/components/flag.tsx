import { cn } from "@/lib/utils";
import { flagSvg } from "@/lib/flags";

const SIZES = {
  xs: "h-4 w-6 rounded-[3px]",
  sm: "h-5 w-[30px] rounded-[4px]",
  md: "h-7 w-10 rounded-md",
  lg: "h-[38px] w-14 rounded-lg",
} as const;

export function Flag({
  code,
  size = "md",
  className,
}: {
  code: string | null | undefined;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 overflow-hidden bg-slate-100 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.1),0_1px_2px_rgba(15,23,42,0.08)] [&>svg]:block [&>svg]:h-full [&>svg]:w-full",
        SIZES[size],
        className,
      )}
      dangerouslySetInnerHTML={{ __html: flagSvg(code) }}
    />
  );
}
