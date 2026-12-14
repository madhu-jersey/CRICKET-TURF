import Link from "next/link";
import { cn } from "@/lib/utils";

type Variant = "flood" | "ghost" | "outline" | "dark" | "danger" | "light";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  flood: "bg-flood text-flood-ink hover:bg-flood-dim shadow-glow disabled:shadow-none",
  ghost: "bg-transparent text-turf hover:bg-surface-low",
  outline: "border border-line bg-surface text-ink hover:border-turf hover:bg-surface-low",
  dark: "bg-turf text-white hover:bg-turf-2",
  danger: "bg-ember text-white hover:bg-[#93000a]",
  light: "border border-line bg-white text-ink hover:border-turf",
};
const sizes: Record<Size, string> = {
  // 44 px tall on phones (finger), 36 px from md up. [SEC-42][SEC-63]
  sm: "h-9 min-h-11 px-3.5 text-sm md:min-h-0",
  md: "h-12 px-5 text-[15px]",
  lg: "h-14 px-7 text-base",
};

export function buttonClass(variant: Variant = "flood", size: Size = "md", extra?: string) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-[background,color,border,transform] duration-[120ms] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 select-none whitespace-nowrap [&_svg]:shrink-0",
    variants[variant],
    sizes[size],
    extra,
  );
}

export function Button({
  variant,
  size,
  className,
  loading,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean }) {
  return (
    <button {...props} disabled={props.disabled || loading} aria-busy={loading || undefined} className={buttonClass(variant, size, className)}>
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant, size, className, ...props }: React.ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link {...props} className={buttonClass(variant, size, className)} />;
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cn("size-4 animate-spin rounded-full border-2 border-current border-r-transparent", className)} />;
}
