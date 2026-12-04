import type { ReactNode } from "react";

export function SettingsCard({
  id,
  title,
  description,
  children,
  footer,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      data-slot="settings-card"
      data-section={id}
      className="scroll-mt-[88px] overflow-hidden rounded-xl border border-border bg-background"
    >
      <div className="border-b border-border px-space-6 py-space-5">
        <h2 id={`${id}-heading`} className="text-heading-h3 text-foreground">
          {title}
        </h2>
        <p className="mt-space-1 text-body-small text-muted-foreground">{description}</p>
      </div>
      <div className="flex flex-col gap-space-5 p-space-6">{children}</div>
      {footer ? (
        <div className="flex flex-wrap items-center justify-end gap-space-3 border-t border-border bg-surface-subtle/50 px-space-6 py-space-4">
          {footer}
        </div>
      ) : null}
    </section>
  );
}

