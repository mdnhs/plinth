import { TextLink } from "@/shared/ui/text-link";

type SectionHeaderProps = {
  title: string;
  suffix?: string;
  subtitle?: string;
  action?: { label: string; href: string };
};

/*
 * Figma Section Header 55:275 (properties title, suffix, subtitle, actionLabel, showAction, showSubtitle,
 * showSuffix): root items-end justify-between, padding 24/32; Text block gap 4 with the Title group
 * (Heading/H2 title plus the muted Label/Default suffix, baseline aligned, gap 10) and the Subtitle
 * (Body/Small); optional Action = Label/Strong foreground text plus a 16px arrow, gap 4, which is the
 * Text Link. Omitted suffix/subtitle/action render nothing.
 */
export function SectionHeader({ title, suffix, subtitle, action }: SectionHeaderProps) {
  return (
    <div className="flex w-full items-end justify-between bg-background px-space-8 py-space-6">
      <div className="flex min-w-0 flex-1 flex-col gap-space-1">
        <div className="flex items-baseline gap-space-2-5">
          <h2 className="text-heading-h2 whitespace-nowrap text-foreground">{title}</h2>
          {suffix ? (
            <p className="text-label-default whitespace-pre text-muted-foreground">{suffix}</p>
          ) : null}
        </div>
        {subtitle ? <p className="text-body-small text-foreground-secondary">{subtitle}</p> : null}
      </div>
      {action ? <TextLink href={action.href}>{action.label}</TextLink> : null}
    </div>
  );
}
