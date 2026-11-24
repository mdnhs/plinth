import type { ReactNode } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";

type EmptyStateProps = {
  icon: IconName;
  title: string;
  description?: string;
  /** One action, usually an Outline `Button` (Figma: "Copy portfolio link" with a leading copy-01). */
  action?: ReactNode;
};

/*
 * Figma Empty State 87:904 (520x283): padding 48/24, gap 12, centred column. Icon wrap 48x48 `muted`,
 * radius xl, padding 12, 24px icon in `foreground`; title Heading/H4 (Figma's line box is 19px, Chrome's
 * `normal` is fractional, so it is pinned); body Body/Small `foreground-secondary`; one action.
 * The title is a paragraph, not a heading: the heading level depends on the page that shows the state.
 * The action wrapper is `flex` so an inline-flex button gains no line-box strut.
 */
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className="flex w-full flex-col items-center gap-space-3 px-space-6 py-space-12 text-center"
    >
      <div
        data-slot="empty-state-icon"
        className="flex shrink-0 rounded-xl bg-muted p-space-3 text-foreground"
      >
        <Icon name={icon} size={24} />
      </div>
      <p data-slot="empty-state-title" className="text-heading-h4 leading-[19px] text-foreground">
        {title}
      </p>
      {description ? (
        <p
          data-slot="empty-state-description"
          className="w-full text-body-small text-foreground-secondary"
        >
          {description}
        </p>
      ) : null}
      {action ? (
        <div data-slot="empty-state-action" className="flex">
          {action}
        </div>
      ) : null}
    </div>
  );
}
