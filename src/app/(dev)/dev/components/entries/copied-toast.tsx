import { CopiedToast } from "@/shared/ui/copied-toast";

// Figma Toast / Copied 59:459. The Figma render is 288x118: the 216x46 toast at (36, 12) on the canvas
// grey (`border`, #e4e4e7) with its Shadow/lg bleed. The frame reproduces that backdrop. Figma rounds the
// text box up to whole pixels (toast 216, Chrome 215.42), so the baseline instance pins min-w 216;
// copied-toast-natural is unpinned and asserted to be within 1px (docs/figma-issues.md).
export function CopiedToastEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div
        data-figma="copied-toast"
        className="flex h-[118px] w-[288px] items-start justify-start bg-border pt-[12px] pl-[36px] [&>[role=status]]:min-w-[216px]"
      >
        <CopiedToast />
      </div>
      <div data-figma="copied-toast-natural" className="inline-flex">
        <CopiedToast />
      </div>
      <div data-figma="copied-toast-custom" className="inline-flex">
        <CopiedToast message="Link copied" />
      </div>
    </div>
  );
}
