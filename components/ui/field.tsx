import { cn } from "@/lib/utils";

export function Label({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label {...p} className={cn("mb-1.5 block text-sm font-semibold text-ink", className)} />;
}

export const inputClass =
  "h-12 w-full rounded-lg border border-line bg-surface px-3.5 text-base text-ink placeholder:text-haze transition focus:border-coal focus:outline-none focus:ring-1 focus:ring-coal disabled:bg-surface-low aria-[invalid=true]:border-ember";

export function Input({ className, ...p }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cn(inputClass, className)} />;
}

export function Select({ className, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cn(inputClass, "pr-3", className)} />;
}

export function FieldError({ id, children }: { id?: string; children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-sm font-medium text-ember">
      {children}
    </p>
  );
}

export function Alert({ tone = "error", children, className }: { tone?: "error" | "info" | "success" | "warn"; children: React.ReactNode; className?: string }) {
  const tones = {
    error: "border-transparent bg-danger-soft text-danger-ink",
    info: "border-transparent bg-surface-mid text-ink",
    success: "border-transparent bg-mint text-mint-ink",
    warn: "border-transparent bg-warn-soft text-warn-ink",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-lg border px-4 py-3 text-sm font-medium", tones[tone], className)}>
      {children}
    </div>
  );
}
