type SectionHeaderProps = { eyebrow: string; title: string; description?: string };

/*
 * Figma Section Header 55:275: padding 24/32, Text block gap 4; Title group = Heading/H2 title with the
 * muted Label/Default suffix beside it (baseline aligned, gap 10); Subtitle Body/Small. The Figma
 * component has no eyebrow above the title: the interface's `eyebrow` is Figma's Suffix (docs/figma-issues.md).
 */
export function SectionHeader({ eyebrow, title, description }: SectionHeaderProps) {
  return (
    <div className="flex w-full items-end justify-between bg-background px-space-8 py-space-6">
      <div className="flex min-w-0 flex-1 flex-col gap-space-1">
        <div className="flex items-baseline gap-space-2-5">
          <h2 className="text-heading-h2 whitespace-nowrap text-foreground">{title}</h2>
          <p className="text-label-default whitespace-pre text-muted-foreground">{eyebrow}</p>
        </div>
        {description ? (
          <p className="text-body-small text-foreground-secondary">{description}</p>
        ) : null}
      </div>
    </div>
  );
}
