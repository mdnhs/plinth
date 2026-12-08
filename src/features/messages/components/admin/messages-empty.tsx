import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";

/**
 * No message at all (MSG-058, Figma Empty State `101:4471`): the shared 520-wide `EmptyState` centred in the inbox
 * card, inbox icon, "No messages yet" and the Outline "Copy portfolio link" (leading copy-01), which copies the site
 * URL (the inbox toasts "Link copied").
 */
export function MessagesEmpty({ onCopyLink }: { onCopyLink: () => void }) {
  return (
    <div
      data-slot="messages-empty"
      className="flex w-full justify-center rounded-xl border border-border bg-card shadow-sm"
    >
      <div className="w-full max-w-[520px]">
        <EmptyState
          icon="inbox"
          title="No messages yet"
          description="When someone fills the Let’s Talk form, it lands here. Share your portfolio link to get the first one."
          action={
            <Button
              variant="outline"
              leadingIcon="copy-01"
              // Figma's Action is 169 wide (101:4471); Chrome sets the label a little narrower.
              className="min-w-[169px]"
              onClick={onCopyLink}
            >
              Copy portfolio link
            </Button>
          }
        />
      </div>
    </div>
  );
}
