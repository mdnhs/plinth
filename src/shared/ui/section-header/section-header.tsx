import { ScrollWords } from "@/shared/ui/scroll-words";
import { TextLink } from "@/shared/ui/text-link";

type SectionHeaderProps = {
  title: string;
  /** Id of the title heading, for the section's `aria-labelledby`. */
  titleId?: string;
  suffix?: string;
  subtitle?: string;
  /** `mobileLabel`: the shorter label Figma uses below 768 ("View all", `65:1633`). */
  action?: { label: string; href: string; mobileLabel?: string };
};

/*
 * Figma Section Header 55:275 (properties title, suffix, subtitle, actionLabel, showAction, showSubtitle,
 * showSuffix): root items-end justify-between, padding 24/32; Text block gap 4 with the Title group
 * (Heading/H2 title plus the muted Label/Default suffix, baseline aligned, gap 10) and the Subtitle
 * (Body/Small); optional Action = Label/Strong foreground text plus a 16px arrow, gap 4, which is the
 * Text Link. Omitted suffix/subtitle/action render nothing. Below 768 (390 frame `65:1633`) the padding is 24/20,
 * the title 24px and the action may use a shorter label.
 */
export function SectionHeader({ title, titleId, suffix, subtitle, action }: SectionHeaderProps) {
  return (
    <div
      data-slot="section-header"
      className="flex w-full items-end justify-between bg-background px-space-5 py-space-6 md:px-space-8"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-space-1">
        <div className="flex items-baseline gap-space-2-5">
          <h2
            id={titleId}
            className="text-heading-h2 whitespace-nowrap text-foreground max-md:text-[24px] max-md:leading-[29px]"
          >
            <ScrollWords>{title}</ScrollWords>
          </h2>
          {suffix ? (
            <p className="text-label-default whitespace-pre text-muted-foreground">{suffix}</p>
          ) : null}
        </div>
        {subtitle ? <p className="text-body-small text-foreground-secondary">{subtitle}</p> : null}
      </div>
      {action ? (
        <TextLink href={action.href}>
          {action.mobileLabel ? (
            <>
              <span className="md:hidden">{action.mobileLabel}</span>
              <span className="max-md:hidden">{action.label}</span>
            </>
          ) : (
            action.label
          )}
        </TextLink>
      ) : null}
    </div>
  );
}
