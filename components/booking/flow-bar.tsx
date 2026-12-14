/** Sticky bottom bar of the booking and pass screens: what it costs on the left, the next step on the right. */
export function FlowBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 bg-surface pb-[max(env(safe-area-inset-bottom),12px)] pt-3 text-ink shadow-[0_-4px_20px_rgb(16_32_58/0.08)]">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-[18px]">{children}</div>
    </div>
  );
}
