import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";

/**
 * The admin 404 (PGS-075, OD-219, undrawn): the shared Empty State (the `101:4484` look) in the `101:4488` stage (1px `border`, radius 14,
 * padding 24, `background`, the state 520 wide) inside the admin shell: file-01, "Page not found", "This admin page doesn't exist or was moved.", primary "Back to Overview". The
 * breadcrumb reads "Admin / Not found" (`breadcrumbForPath`); admin responses are `noindex` (SEO-007).
 */
export default function AdminNotFound() {
  return (
    <div
      data-slot="admin-not-found"
      className="flex flex-col items-center rounded-xl border border-border bg-background p-space-6"
    >
      <div data-slot="admin-not-found-state" className="flex w-full max-w-[520px]">
        <EmptyState
          icon="file-01"
          title="Page not found"
          description="This admin page doesn't exist or was moved."
          action={
            <Button asChild variant="primary">
              <Link href="/admin">Back to Overview</Link>
            </Button>
          }
        />
      </div>
    </div>
  );
}
