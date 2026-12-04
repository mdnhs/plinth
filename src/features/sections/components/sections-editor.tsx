// client: renders the interactive desktop Sections & layout screen
"use client";

import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { Switch } from "@/shared/ui/switch";
import { formatSavedTimestamp, HERO_META, SECTION_META } from "../lib/section-meta";
import { useSectionsLayout } from "../lib/use-sections-layout";
import type { HomepageLayout, SectionSummary, SectionType } from "../schemas/sections";

export type SectionsEditorProps = {
  initialLayout: HomepageLayout;
  initialSummaries?: Partial<Record<SectionType, SectionSummary>>;
};

/**
 * Interactive Sections & layout page (`SEC-010..025, 046`, Figma `91:1178`).
 * Combines the locked Hero row, 6 reorderable/toggleable section rows, live homepage order preview,
 * and automatic 500 ms coalesced persistence.
 */
export function SectionsEditor({ initialLayout, initialSummaries = {} }: SectionsEditorProps) {
  const {
    sections,
    saveState,
    updatedAt,
    movingType,
    keyboardMovingType,
    liveAnnouncement,
    toggleVisible,
    handleReorderKeyDown,
    startPointerDrag,
    registerRowRef,
  } = useSectionsLayout(initialLayout);

  const movingLabel = movingType ? SECTION_META[movingType].label : null;
  const visibleSections = sections.filter((section) => section.visible);

  const rowClasses =
    "flex items-center gap-space-3-5 py-space-3 pr-space-4 pl-space-3";

  return (
    <div className="flex flex-col gap-space-6">
      {/* Page header 91:1339: title block and actions bottom-aligned (items-end), gap 16; actions gap 8. */}
      <div data-slot="sections-header" className="flex items-end gap-space-4">
        <div className="flex min-w-px flex-1 flex-col gap-space-1">
          <h1 className="text-heading-admin-page text-foreground">Sections &amp; layout</h1>
          <p className="text-body-small text-foreground-secondary">
            Choose which sections appear on your homepage and in what order. Changes save
            automatically.
          </p>
        </div>

        <div data-slot="sections-header-actions" className="flex shrink-0 items-center gap-space-2">
          <p
            role="status"
            data-slot="sections-save-status"
            className="flex items-center gap-space-1-5 text-caption leading-4 text-muted-foreground"
          >
            {saveState === "saving" ? (
              <>
                <Icon name="refresh" size={16} className="text-muted-foreground" />
                <span>Saving…</span>
              </>
            ) : saveState === "error" ? (
              <>
                <Icon name="alert-circle" size={16} className="text-destructive" />
                <span className="text-destructive">Changes couldn&apos;t save</span>
              </>
            ) : (
              <>
                <Icon name="checkmark-circle-02" size={16} className="text-brand" />
                <span>Saved automatically · {formatSavedTimestamp(updatedAt)}</span>
              </>
            )}
          </p>

          <Button asChild variant="outline">
            <a href="/" target="_blank" rel="noopener noreferrer">
              <Icon name="view" size={16} />
              Preview homepage
            </a>
          </Button>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </p>

      <div className="grid items-start gap-space-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section
          aria-label="Homepage sections"
          data-slot="sections-card"
          className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
        >
          {/* List header 91:1346: `surface-subtle`, padding 12/20, Caption `muted-foreground`. */}
          <div
            data-slot="sections-list-header"
            className="flex items-start gap-space-2 border-b border-border bg-surface-subtle px-space-5 py-space-3 text-caption leading-4 text-muted-foreground"
          >
            <span className="min-w-px flex-1">
              {movingLabel
                ? `Moving “${movingLabel}” — drag, or use ↑ ↓ then Space to drop · Esc cancels`
                : "Drag handles to reorder, or focus a handle and press Space then ↑ ↓"}
            </span>
            <span className="shrink-0">Visible</span>
          </div>

          {/* Rows 91:1349..91:1592 (each with a 1px bottom stroke, the last without): padding 12/16/12/12, gap 14: the 18px handle (lock on Hero) at x 12, the Mono/Small
              index at x 44, the 34px icon tile (padding 8, radius md, `muted`), the name/meta stack (gap 2), the
              switch or the "Always shown" pill, and the ghost Edit button. */}
          <ol data-slot="sections-list">
            <li
              data-slot="section-row"
              data-section="hero"
              className={`${rowClasses} border-b border-border bg-background`}
            >
              <span
                aria-hidden="true"
                data-slot="section-handle-locked"
                className="flex size-[18px] shrink-0 items-center justify-center text-muted-foreground"
              >
                <Icon name="lock" size={18} />
              </span>
              <span
                data-slot="section-index"
                className="w-[15px] shrink-0 text-mono-small text-muted-foreground tabular-nums"
              >
                01
              </span>
              <span
                aria-hidden="true"
                data-slot="section-icon"
                className="flex size-[34px] shrink-0 items-center justify-center rounded-md bg-muted text-foreground"
              >
                <Icon name={HERO_META.icon} size={18} />
              </span>
              <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
                <span className="text-label-strong leading-[19px] text-foreground">
                  {HERO_META.label}
                </span>
                <span className="truncate text-caption leading-4 text-muted-foreground">
                  {HERO_META.summary}
                </span>
              </div>
              <span
                data-slot="section-always-shown"
                className="inline-flex min-w-[95px] shrink-0 justify-center rounded-full bg-muted px-space-2 py-space-1 text-caption leading-4 whitespace-nowrap text-muted-foreground"
              >
                Always shown
              </span>
              <Button asChild variant="ghost" className="shrink-0">
                <Link href={HERO_META.editHref}>
                  Edit
                  <Icon name="arrow-right-02" size={16} />
                </Link>
              </Button>
            </li>

            {sections.map((section, index) => {
              const meta = SECTION_META[section.type];
              const summary = initialSummaries[section.type];
              const isMoving = movingType === section.type;
              const position = index + 2;
              const orderLabel = String(position).padStart(2, "0");

              const row = (
                <div
                  key="row"
                  data-slot={isMoving ? "section-row-lifted" : "section-row-body"}
                  className={
                    isMoving
                      ? // Lifted card 91:1409: inset 13 inside the card (x 14 with the border), 6px above the drop
                        // slot, 1px `border`, radius xl, `background`, Shadow/lg.
                        `${rowClasses} absolute inset-x-[13px] top-[-6px] z-10 rounded-xl border border-border bg-background shadow-lg`
                      : `${rowClasses} bg-background`
                  }
                >
                  <button
                    type="button"
                    aria-label={`Reorder ${meta.label}`}
                    aria-pressed={keyboardMovingType === section.type}
                    data-slot="section-handle"
                    onPointerDown={(event) => startPointerDrag(section.type, event)}
                    onKeyDown={(event) => handleReorderKeyDown(section.type, event)}
                    className="flex size-[18px] shrink-0 cursor-grab touch-none items-center justify-center rounded-xs text-muted-foreground outline-none hover:text-foreground focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-ring focus-visible:focus-forced active:cursor-grabbing"
                  >
                    <Icon name="drag-drop-vertical" size={18} />
                  </button>

                  <span
                    data-slot="section-index"
                    className="w-[15px] shrink-0 text-mono-small text-muted-foreground tabular-nums"
                  >
                    {orderLabel}
                  </span>

                  <span
                    aria-hidden="true"
                    data-slot="section-icon"
                    className={[
                      "flex size-[34px] shrink-0 items-center justify-center rounded-md bg-muted text-foreground",
                      !section.visible ? "opacity-50" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <Icon name={meta.icon} size={18} />
                  </span>

                  <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
                    <span
                      className={[
                        "text-label-strong leading-[19px]",
                        section.visible ? "text-foreground" : "text-muted-foreground",
                      ].join(" ")}
                    >
                      {meta.label}
                    </span>
                    {summary ? (
                      <span
                        className={[
                          "flex items-center gap-space-1-5 truncate text-caption leading-4",
                          summary.tone === "error" ? "text-destructive" : "text-muted-foreground",
                        ].join(" ")}
                      >
                        {summary.tone === "error" ? <Icon name="alert-circle" size={14} /> : null}
                        <span className="truncate">{summary.text}</span>
                      </span>
                    ) : null}
                  </div>

                  <Switch
                    checked={section.visible}
                    onCheckedChange={(checked) => toggleVisible(section.type, checked)}
                    label={`Show ${meta.label} on the homepage`}
                    labelHidden
                  />

                  <Button asChild variant="ghost" className="shrink-0">
                    <Link href={meta.editHref}>
                      Edit
                      <Icon name="arrow-right-02" size={16} />
                    </Link>
                  </Button>
                </div>
              );

              return (
                <li
                  key={section.type}
                  ref={registerRowRef(section.type)}
                  data-slot="section-row"
                  data-section={section.type}
                  data-moving={isMoving ? "true" : "false"}
                  className={[
                    "border-b border-border last:border-b-0",
                    isMoving ? "relative px-space-2 py-space-1-5" : "",
                  ].join(" ")}
                >
                  {/* Moving (91:1178): the row's place becomes the Drop slot 121:910 (padding 6/8; a 702x60 dashed
                      1.5px `success` slot on `success-subtle`, radius lg) and the row floats lifted above it. The row
                      element keeps its key, so the focused handle stays focused. */}
                  {isMoving ? (
                    <div
                      key="slot"
                      data-slot="section-drop-slot"
                      className="flex h-[60px] items-center justify-center rounded-lg border-[1.5px] border-dashed border-success bg-success-subtle text-caption leading-4 text-success-foreground"
                    >
                      Drop here · {meta.label} moves to position {position}
                    </div>
                  ) : null}
                  {row}
                </li>
              );
            })}
          </ol>
        </section>

        <aside aria-label="Live homepage preview" className="flex flex-col gap-space-4">
          {/* Card / Live order 91:1631: padding 20, gap 12, Shadow/sm; H4 title and Caption subtitle; the Mini page
              121:7028 (`muted`, padding 8, gap 6, radius lg) with the navbar sketch, 44px Hero block and 30px
              blocks (radius sm, padding 0/8/0/10, gap 8), the moving block on `success-subtle` with a 1.5px
              `success` border and a "Moving" tag, and the 22px footer row. */}
          <div
            data-slot="sections-live-preview"
            className="flex flex-col gap-space-3 rounded-xl border border-border bg-card p-space-5 shadow-sm"
          >
            <h2 className="text-heading-h4 leading-[19px] text-foreground">
              How your homepage reads
            </h2>
            <p className="text-caption leading-4 text-muted-foreground">
              Top to bottom, as visitors scroll. Updates while you drag.
            </p>

            <div
              data-slot="sections-mini-page"
              className="flex flex-col gap-space-1-5 rounded-lg bg-muted p-space-2"
            >
              <div
                aria-hidden="true"
                data-slot="preview-navbar"
                className="flex h-5 items-center gap-space-1-5 rounded-sm bg-background px-space-2-5"
              >
                <span className="size-2 shrink-0 rounded-full bg-border-strong" />
                <span className="h-1 w-9 shrink-0 rounded-[2px] bg-border" />
                <span className="min-w-px flex-1" />
                <span className="h-1 w-[22px] shrink-0 rounded-[2px] bg-primary" />
              </div>

              <div
                data-slot="preview-row"
                data-section="hero"
                className="flex h-11 items-center gap-space-2 rounded-sm bg-background pr-space-2 pl-space-2-5"
              >
                <span className="shrink-0 text-mono-xsmall text-muted-foreground tabular-nums">
                  01
                </span>
                <span className="min-w-px flex-1 text-label-small leading-[18px] text-foreground">
                  Hero
                </span>
                <span aria-hidden="true" className="flex shrink-0 flex-col items-end gap-space-1">
                  <span className="h-1 w-12 rounded-[2px] bg-border" />
                  <span className="h-1 w-8 rounded-[2px] bg-border" />
                </span>
              </div>

              {visibleSections.map((section, idx) => {
                const meta = SECTION_META[section.type];
                const isMoving = movingType === section.type;
                const displayIndex = String(idx + 2).padStart(2, "0");

                return (
                  <div
                    key={section.type}
                    data-slot="preview-row"
                    data-section={section.type}
                    data-moving={isMoving ? "true" : "false"}
                    className={[
                      "flex h-[30px] items-center gap-space-2 rounded-sm pr-space-2 pl-space-2-5",
                      isMoving
                        ? "border-[1.5px] border-success bg-success-subtle text-success-foreground"
                        : "bg-background text-foreground",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "shrink-0 text-mono-xsmall tabular-nums",
                        isMoving ? "text-success-foreground" : "text-muted-foreground",
                      ].join(" ")}
                    >
                      {displayIndex}
                    </span>
                    <span className="min-w-px flex-1 text-label-small leading-[18px]">
                      {meta.shortLabel}
                    </span>
                    {isMoving ? (
                      <span className="shrink-0 rounded-full bg-background px-space-1-5 py-0.5 text-caption leading-4 text-success-foreground">
                        Moving
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="h-1 w-7 shrink-0 rounded-[2px] bg-border"
                      />
                    )}
                  </div>
                );
              })}

              <p
                data-slot="preview-footer"
                className="flex h-[22px] items-center justify-center rounded-sm bg-background text-caption leading-4 text-muted-foreground"
              >
                Footer · menu lists visible sections only
              </p>
            </div>
          </div>

          {/* Tip 91:1652: `success-subtle`, 1px `success-border`, radius lg, padding 12/14, gap 10, the 18px alert-circle
              and Caption `brand-foreground`. */}
          <div
            data-slot="sections-tip"
            className="flex items-start gap-space-2-5 rounded-lg border border-success-border bg-success-subtle px-space-3-5 py-space-3 text-caption leading-4 text-brand-foreground"
          >
            <Icon name="alert-circle" size={18} className="shrink-0" />
            <p className="min-w-px flex-1">
              Hidden sections are also removed from the footer menu, so visitors never land on an
              empty page.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
