import { TextLink } from "@/shared/ui/text-link";

// Figma's label box is a whole 80px ("View details" 14px semibold); Chrome's is fractional, which moves
// the icon by a fraction, and Figma centres the 16px icon at y=1.5 while Chrome snaps it to 2 (hence the
// half-pixel translate). The default/hover/focus instances pin the label to 80px so the visual layer
// compares like with like (docs/figma-issues.md); the natural width is asserted on text-link-external.
// The Figma Focus render (64:1538, 108x27) shows the 1px ring border but not the 3px spread shadow
// (docs/figma-issues.md). text-link-focus drops the shadow for the visual layer; text-link-focus-ring
// keeps the real ring and is asserted on its computed shadow.
// Hover and Focus are forced by the specs. The Focus frame is padded 4px to include the ring (108x27).
const href = "/dev/components#text-link";

export function TextLinkEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div
        data-figma="text-link-default"
        className="inline-flex [&_span]:min-w-[80px] [&_svg]:-translate-y-[0.5px]"
      >
        <TextLink href={href}>View details</TextLink>
      </div>
      <div
        data-figma="text-link-hover"
        className="inline-flex [&_span]:min-w-[80px] [&_svg]:-translate-y-[0.5px]"
      >
        <TextLink href={href}>View details</TextLink>
      </div>
      <div
        data-figma="text-link-focus"
        className="inline-flex bg-background p-1 [&_span]:min-w-[80px] [&_svg]:-translate-y-[0.5px] [&>a:focus-visible]:shadow-none"
      >
        <TextLink href={href}>View details</TextLink>
      </div>
      <div data-figma="text-link-focus-ring" className="inline-flex bg-background p-1">
        <TextLink href={href}>View details</TextLink>
      </div>
      <div data-figma="text-link-external" className="inline-flex">
        <TextLink href="https://example.com" external>
          View details
        </TextLink>
      </div>
    </div>
  );
}
