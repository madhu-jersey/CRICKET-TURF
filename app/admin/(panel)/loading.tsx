import { Skeleton } from "@/components/admin/shell";

/** Shown the moment a menu item is tapped, while the page's data loads. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      <Skeleton className="h-9 w-48 rounded-xl" />
      <Skeleton className="h-24" />
      <Skeleton className="h-20" />
      <Skeleton className="h-20" />
      <Skeleton className="h-20" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
