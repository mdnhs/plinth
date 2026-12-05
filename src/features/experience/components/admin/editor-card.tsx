import type { ReactNode } from "react";

/**
 * The editor card shell of `2062:8518`: `card` fill, 1px `border`, radius xl, Shadow/sm; header padding 16/24 with
 * a bottom stroke (Heading/H4 title, optional Caption description, gap 2); body padding 20/24/24.
 */
export function EditorCard({
  title,
  description,
  slot,
  bodyGap = "gap-space-5",
  children,
}: {
  title: string;
  description?: string;
  slot: string;
  /** Body gap: 20 (Basics, Content, Search & sharing, Visibility) or 16 (Gallery). */
  bodyGap?: "gap-space-5" | "gap-space-4";
  children: ReactNode;
}) {
  const id = `${slot}-title`;
  return (
    <section
      aria-labelledby={id}
      data-testid={slot}
      data-slot="experience-card"
      className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
    >
      <div
        data-slot="experience-card-header"
        className="flex flex-col gap-space-0-5 border-b border-border px-space-6 py-space-4"
      >
        <h2 id={id} className="text-heading-h4 leading-[19px] text-foreground">
          {title}
        </h2>
        {description ? (
          <p className="text-caption leading-4 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div
        data-slot="experience-card-body"
        className={`flex flex-col px-space-6 pt-space-5 pb-space-6 ${bodyGap}`}
      >
        {children}
      </div>
    </section>
  );
}

/** A label + caption stack with a control on the right (the toggles of `100:5217`, `100:5309`): gap 16. */
export function ToggleRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div data-slot="experience-toggle" className="flex items-center gap-space-4">
      <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
        <span className="text-label-small leading-[18px] text-foreground" aria-hidden="true">
          {title}
        </span>
        <span className="text-caption leading-4 text-muted-foreground">{description}</span>
      </div>
      {children}
    </div>
  );
}
