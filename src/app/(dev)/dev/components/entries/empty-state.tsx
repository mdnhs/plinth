import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";

// Figma Empty State 87:904 (520x283) with the node's own copy. It has no fill, so the Figma render shows
// the canvas grey (`border`, #e4e4e7); the baseline frame reproduces it. Figma rounds the action label
// box up to whole pixels (169 against Chrome 168.27), so the fixture pins the button at 169 (Task 7 rule), start-aligned
// so the icon stays at the padding edge as in Figma.
export function EmptyStateEntry() {
  return (
    <div data-figma="empty-state" className="flex w-[520px] bg-border">
      <EmptyState
        icon="inbox"
        title="No messages yet"
        description="When someone fills the Let’s Talk form, it lands here. Share your portfolio link to get the first one."
        action={
          <Button variant="outline" leadingIcon="copy-01" className="min-w-[169px] justify-start">
            Copy portfolio link
          </Button>
        }
      />
    </div>
  );
}
