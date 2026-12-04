export type HeroEmptyStateProps = {
  /** The site title from settings: the only name shown before a profile is published. */
  siteTitle: string;
  /** The site description from settings, when set. */
  description?: string;
};

/**
 * Public `/` before the owner publishes a profile (`PRO-041`): the hero column with the site title only. It invents
 * no identity, links or buttons; no Figma node exists for this state yet (owner question), so it reuses the
 * hero's column, border and type tokens.
 */
export function HeroEmptyState({ siteTitle, description }: HeroEmptyStateProps) {
  return (
    <section
      id="hero"
      aria-label={siteTitle}
      className="relative w-full border-b border-border bg-background"
    >
      <div className="mx-auto flex w-full max-w-[896px] flex-col gap-space-4 bg-background px-space-5 py-space-10 md:border-x md:border-border md:px-space-8">
        <h1 className="text-heading-h1 text-foreground">{siteTitle}</h1>
        {description ? (
          <p className="max-w-[740px] text-body-default leading-7 text-foreground-secondary">
            {description}
          </p>
        ) : null}
      </div>
    </section>
  );
}
