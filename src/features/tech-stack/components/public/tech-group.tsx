import type { CSSProperties } from "react";
import {
  SCROLL_SPEED_SECONDS,
  type DisplaySettings,
  type PublicTechStack,
} from "../../schemas/tech-stack";
import { TechPill } from "./tech-pill";

export type TechGroupProps = {
  /** One group with its visible technologies in order (TEC-008). */
  group: PublicTechStack["groups"][number];
  display: DisplaySettings;
  /** The id of the group label, which names the group's list (TEC-086). */
  headingId: string;
};

/**
 * One group row (TEC-061): Figma `Group / Frontend` (`2019:2425`, 1440). From 768 the label column (Mono/Eyebrow 11,
 * tracking 1.32, `foreground-secondary`, upper-cased by CSS, 150 wide) + 24 + the wrapping pills (gap 8); every group
 * after the first has a 1px `border` top and 16 above. At 390 (`124:2804`) the label sits above the pills (gap 10)
 * and the groups are 20 apart with no rule.
 *
 * Auto-scroll (TEC-064, OD-175, undrawn): the pills slide in one line, rendered twice (the copy `aria-hidden` and
 * `inert`), masked at both ends, at 40 / 25 / 15 s per loop, paused while the group is hovered or holds focus (the
 * list is focusable then, WCAG 2.2.2). The focus indicator is a 2px `ring` outline around the whole group row,
 * drawn by the row so the moving line's clip and end masks cannot cut it and nothing shifts (an outline takes no
 * space). Under `prefers-reduced-motion: reduce` the animation is off, the copy is not
 * laid out and the line wraps exactly as the static row. CSS only, no client island.
 */
export function TechGroup({ group, display, headingId }: TechGroupProps) {
  const moving = display.autoScroll;
  // Something to pause or reveal: the list takes focus (hover has no keyboard equivalent otherwise).
  const focusable = moving || display.grayscaleUntilHover;
  const pills = group.items.map((item, index) => (
    <TechPill
      key={`${index}-${item.name}`}
      item={item}
      showName={display.showNames}
      grayscale={display.grayscaleUntilHover}
    />
  ));
  const listClass = "flex gap-space-2";
  return (
    <div
      data-slot="tech-group"
      className="group/tech flex flex-col items-start gap-[10px] has-[[data-slot=tech-group-list]:focus-visible]:outline-2 has-[[data-slot=tech-group-list]:focus-visible]:outline-offset-4 has-[[data-slot=tech-group-list]:focus-visible]:outline-ring md:flex-row md:gap-space-6 md:border-border md:not-first:border-t md:not-first:pt-space-4"
    >
      <h3
        id={headingId}
        data-slot="tech-group-label"
        className="text-mono-eyebrow break-words text-foreground-secondary uppercase transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/tech:text-foreground md:w-[150px] md:shrink-0"
      >
        {group.name}
      </h3>
      {moving ? (
        <div
          data-slot="tech-marquee"
          className="min-w-0 self-stretch overflow-hidden md:flex-1 [mask-image:linear-gradient(to_right,transparent,#000_32px,#000_calc(100%-32px),transparent)] motion-reduce:overflow-visible motion-reduce:[mask-image:none]"
        >
          <div
            data-slot="tech-marquee-track"
            style={
              {
                "--tech-marquee-duration": `${SCROLL_SPEED_SECONDS[display.scrollSpeed]}s`,
              } as CSSProperties
            }
            className="flex w-max animate-[tech-marquee_var(--tech-marquee-duration)_linear_infinite] group-hover/tech:[animation-play-state:paused] group-focus-within/tech:[animation-play-state:paused] motion-reduce:w-auto motion-reduce:animate-none"
          >
            <ul
              aria-labelledby={headingId}
              tabIndex={0}
              data-slot="tech-group-list"
              className={`${listClass} shrink-0 pr-space-2 outline-none focus-forced motion-reduce:shrink motion-reduce:grow motion-reduce:flex-wrap motion-reduce:pr-0`}
            >
              {pills}
            </ul>
            <ul
              aria-hidden="true"
              inert
              data-slot="tech-group-copy"
              className={`${listClass} shrink-0 pr-space-2 motion-reduce:hidden`}
            >
              {pills}
            </ul>
          </div>
        </div>
      ) : (
        <ul
          aria-labelledby={headingId}
          tabIndex={focusable ? 0 : undefined}
          data-slot="tech-group-list"
          className={`${listClass} min-w-0 flex-wrap self-stretch md:flex-1 ${
            focusable ? "outline-none focus-forced" : ""
          }`}
        >
          {pills}
        </ul>
      )}
    </div>
  );
}
