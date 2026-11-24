import { NavLink } from "@/shared/ui/nav-link";

// Figma sizes text boxes up to whole pixels ("Link" 13px = 25, 14px semibold = 28) while Chrome keeps
// fractional widths (24.47, 27.02), which shifts the focus ring and indicator by a fraction. These
// instances pin the link to the Figma width (min-w) so the visual layer compares like with like; the
// natural width is asserted separately (nav-link-natural, docs/figma-issues.md).
// The Figma Focus render (node 60:368, 57x52) shows the 1px ring border but not the 3px spread shadow
// its Focus/ring style lists (docs/figma-issues.md). nav-link-focus drops the shadow so the visual layer
// can compare the rest; nav-link-focus-ring keeps the real ring and is asserted on its computed shadow.
// Hover and Focus are CSS states: the specs force them (locator.hover / locator.focus) on these
// instances. The Focus frame is padded 4px (1px margin-box growth + 3px ring) = the 57x52 Figma baseline.
const href = "/dev/components#nav-link";

export function NavLinkEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div
        data-figma="nav-link-default"
        className="inline-flex [&>a]:min-w-[49px] [&>a:focus-visible]:min-w-[51px]"
      >
        <NavLink href={href}>Link</NavLink>
      </div>
      <div data-figma="nav-link-active" className="inline-flex [&>a]:min-w-[52px]">
        <NavLink href={href} active>
          Link
        </NavLink>
      </div>
      <div
        data-figma="nav-link-hover"
        className="inline-flex [&>a]:min-w-[49px] [&>a:focus-visible]:min-w-[51px]"
      >
        <NavLink href={href}>Link</NavLink>
      </div>
      <div
        data-figma="nav-link-focus"
        className="inline-flex bg-background p-1 [&>a]:min-w-[49px] [&>a:focus-visible]:min-w-[51px] [&>a:focus-visible]:shadow-none"
      >
        <NavLink href={href}>Link</NavLink>
      </div>
      <div data-figma="nav-link-focus-ring" className="inline-flex bg-background p-1">
        <NavLink href={href}>Link</NavLink>
      </div>
      <div data-figma="nav-link-natural" className="inline-flex">
        <NavLink href={href}>Link</NavLink>
        <NavLink href={href} active>
          Link
        </NavLink>
      </div>
    </div>
  );
}
