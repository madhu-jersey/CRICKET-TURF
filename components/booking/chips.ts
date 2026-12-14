import { cn } from "@/lib/utils";

/** Time chip look, shared by the slot grid and the monthly pass. */
export const chipClass = (state: "on" | "free" | "off") =>
  cn(
    "tap flex min-h-14 w-full flex-col items-center justify-center rounded-lg border px-1 py-2 text-center leading-tight transition duration-[120ms] ease-out",
    state === "on" && "border-coal bg-coal text-white",
    state === "free" && "border-transparent bg-surface-low text-brand hover:border-coal active:scale-95",
    state === "off" && "cursor-not-allowed border-transparent text-haze",
  );
