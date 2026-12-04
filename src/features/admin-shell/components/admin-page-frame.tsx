import type { ReactNode } from "react";

/**
 * Standard admin page frame (Figma 90:817): Heading/Admin Page title, optional one-line description,
 * optional actions on the right, and body (dashed empty slot when omitted for unbuilt slices, ADM-012).
 */
export function AdminPageFrame({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col gap-space-6">
      <div className="flex flex-wrap items-end justify-between gap-space-4">
        <div className="flex min-w-px flex-1 flex-col gap-space-1">
          <h1 className="text-heading-admin-page text-foreground">{title}</h1>
          {description ? (
            <p className="text-body-small text-foreground-secondary">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-space-2">{actions}</div> : null}
      </div>
      {children ?? (
        <div
          data-slot="admin-empty-slot"
          className="min-h-[420px] flex-1 rounded-xl border border-dashed border-border"
        />
      )}
    </div>
  );
}

