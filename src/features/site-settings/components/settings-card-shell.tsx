import type { ReactNode } from "react";

/** Settings card (Figma `99:3570` and siblings): `card` fill, 1px `border`, radius xl, Shadow/sm. */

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
      className="scroll-mt-[88px] overflow-hidden rounded-xl border border-border bg-card shadow-sm"
    >
      {/* Header 99:3571: padding 16/24, gap 2, H4 title and Caption description, bottom stroke. */}
      <div
        data-slot="settings-card-header"
        className="flex flex-col gap-space-0-5 border-b border-border px-space-6 py-space-4"
      >
        <h2 id={`${id}-heading`} className="text-heading-h4 leading-[19px] text-foreground">
          {title}
        </h2>
        <p className="text-caption leading-4 text-muted-foreground">{description}</p>
      </div>
      {/* Body 99:3574: padding 20/24/24, gap 20. */}
      <div
        data-slot="settings-card-body"
        className="flex flex-col gap-space-5 px-space-6 pt-space-5 pb-space-6"
      >
        {children}
      </div>
      {/* Footer 105:4610: `surface-subtle`, top stroke, padding 12/24, actions at the right. */}
      {footer ? (
        <div
          data-slot="settings-card-footer"
          className="flex flex-wrap items-center justify-end gap-space-3 border-t border-border bg-surface-subtle px-space-6 py-space-3"
        >
          {footer}
        </div>
      ) : null}
    </section>
  );
}
