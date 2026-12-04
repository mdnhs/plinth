// client: error boundaries must be client components (Next), and Retry calls reset()
"use client";

import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";

/** Route-level error boundary inside the admin shell (`ADM-047`, `OD-60`). */
export default function AdminShellError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-xl border border-border bg-card">
      <EmptyState
        icon="alert-circle"
        title="Couldn't load this page"
        description="Something went wrong while reading the latest data. Try again in a moment."
        action={
          <Button type="button" variant="outline" leadingIcon="refresh" onClick={reset}>
            Retry
          </Button>
        }
      />
    </div>
  );
}

