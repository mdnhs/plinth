// client: mobile Site tab homepage section list sharing order + visibility autosave
"use client";

import { Icon } from "@/shared/ui/icon/icon";
import { Switch } from "@/shared/ui/switch";
import { HERO_META, SECTION_META } from "../lib/section-meta";
import { useSectionsLayout } from "../lib/use-sections-layout";
import type { HomepageLayout } from "../schemas/sections";

/**
 * Compact mobile Site hub section list (`SEC-030`, `SEC-031`, Figma `109:5316`): Hero locked
 * first (`Always shown`) followed by every configurable section with drag handle and Switch.
 * Rows as drawn in `109:5374` (e.g. `109:5460`): 52 high, padding 10/14/10/10, gap 12, 1px `border`
 * below (none on the last), the 20px handle and section icons, the Caption label and the Switch, in
 * the `card` list. The handle's 44px target reaches to the row's left edge and under the gap, so the
 * drawn icon positions are kept.
 */
const ROW =
  "flex h-[52px] items-center gap-space-3 border-b border-border py-[10px] pr-[14px] pl-[10px] last:border-b-0";

export function MobileSiteSections({ initialLayout }: { initialLayout: HomepageLayout }) {
  const {
    sections,
    saveState,
    movingType,
    keyboardMovingType,
    liveAnnouncement,
    toggleVisible,
    handleReorderKeyDown,
    startPointerDrag,
    registerRowRef,
  } = useSectionsLayout(initialLayout);

  return (
    <section aria-label="Homepage sections" className="flex flex-col gap-space-3">
      <div className="flex items-center justify-between px-space-1">
        <h2 className="text-label-group text-foreground-secondary uppercase">
          Homepage sections
        </h2>
        <span
          role="status"
          data-slot="mobile-sections-save-status"
          className={
            saveState === "error"
              ? "text-caption text-destructive"
              : saveState === "saving"
                ? "text-caption text-muted-foreground"
                : "text-caption text-brand-foreground"
          }
        >
          {saveState === "saving"
            ? "Saving…"
            : saveState === "error"
              ? "Couldn't save"
              : "Saved automatically"}
        </span>
      </div>

      <p className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </p>

      <ol className="overflow-hidden rounded-xl border border-border bg-card">
        <li data-slot="mobile-section-row" data-section="hero" className={ROW}>
          <span
            aria-hidden="true"
            className="flex size-5 shrink-0 items-center justify-center text-muted-foreground"
          >
            <Icon name="lock" size={20} />
          </span>
          <span
            aria-hidden="true"
            className="flex size-5 shrink-0 items-center justify-center text-foreground"
          >
            <Icon name={HERO_META.icon} size={20} />
          </span>
          <span
            data-slot="mobile-section-label"
            className="min-w-px flex-1 truncate text-caption text-foreground"
          >
            {HERO_META.label}
          </span>
          <span className="text-caption text-muted-foreground">Always shown</span>
        </li>

        {sections.map((section) => {
          const meta = SECTION_META[section.type];
          const isMoving = movingType === section.type;
          const isKeyboardMoving = keyboardMovingType === section.type;

          return (
            <li
              key={section.type}
              ref={registerRowRef(section.type)}
              data-slot="mobile-section-row"
              data-section={section.type}
              data-moving={isMoving ? "true" : "false"}
              className={`${ROW}${isMoving ? " bg-brand-subtle" : ""}`}
            >
              <button
                type="button"
                aria-label={`Reorder ${meta.label}`}
                aria-pressed={isKeyboardMoving}
                onPointerDown={(event) => startPointerDrag(section.type, event)}
                onKeyDown={(event) => handleReorderKeyDown(section.type, event)}
                data-slot="mobile-section-handle"
                // 44x44 from the row's left edge; the 20px icon sits 10 in, as drawn, and the next icon 42 in.
                className="-mr-[14px] -ml-[10px] flex size-11 shrink-0 cursor-grab touch-none items-center justify-start rounded-md pl-[10px] text-muted-foreground outline-none hover:bg-muted focus-visible:ring-focus"
              >
                <Icon name="drag-drop-vertical" size={20} />
              </button>
              <span
                aria-hidden="true"
                data-slot="mobile-section-icon"
                className="pointer-events-none flex size-5 shrink-0 items-center justify-center text-foreground"
              >
                <Icon name={meta.icon} size={20} />
              </span>
              <span
                data-slot="mobile-section-label"
                className="min-w-px flex-1 truncate text-caption text-foreground"
              >
                {meta.shortLabel}
              </span>
              <Switch
                checked={section.visible}
                onCheckedChange={(checked) => toggleVisible(section.type, checked)}
                label={`Show ${meta.label} on the homepage`}
                labelHidden
                expandedTouchTarget
              />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

