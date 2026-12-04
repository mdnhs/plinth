import { SkeletonRow } from "@/shared/ui/skeleton-row";

/** Steady skeleton card (`ADM-047`, `ADM-062`, Figma `101:4522`) shared by route `loading.tsx` files. */
export function AdminSkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-space-6">
      <span className="sr-only">Loading content</span>
      <div className="flex flex-col gap-space-2">
        <div className="h-8 w-48 rounded-md bg-muted" />
        <div className="h-4 w-80 max-w-full rounded-sm bg-muted" />
      </div>
      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        {Array.from({ length: rows }, (_, i) => (
          <SkeletonRow key={i} />
        ))}
      </div>
    </div>
  );
}
