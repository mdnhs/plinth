// client: interactive Cover Background Picker dialog (135:5256 desktop, 135:6425 mobile)
"use client";

import { useMemo, useState } from "react";
import type { CoverBgConfigRow } from "@/server/db/schema";
import type { ThemeAccent } from "@/shared/lib/theme";
import { BottomSheet } from "@/shared/ui/bottom-sheet";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/shared/ui/dialog";
import { Icon } from "@/shared/ui/icon/icon";
import { SearchField } from "@/shared/ui/search-field";
import { Sheet } from "@/shared/ui/sheet";
import { Switch } from "@/shared/ui/switch";
import {
  COVER_BACKGROUNDS,
  COVER_BG_BY_SLUG,
  COVER_BG_CATEGORIES,
  type CoverBgCategory,
} from "../catalog";
import { CoverBackgroundCanvas } from "./cover-background-canvas";
import { CoverThumbnail } from "./cover-thumbnail";

const ACCENT_LABEL: Record<ThemeAccent, string> = {
  green: "Greens from your theme instead of the original palette.",
  blue: "Blues from your theme instead of the original palette.",
  violet: "Violets from your theme instead of the original palette.",
  orange: "Oranges from your theme instead of the original palette.",
  rose: "Roses from your theme instead of the original palette.",
};

function CustomizeControls({
  config,
  onChange,
  accent,
}: {
  config: CoverBgConfigRow;
  onChange: (next: CoverBgConfigRow) => void;
  accent?: ThemeAccent;
}) {
  const colorDesc = accent ? ACCENT_LABEL[accent] : ACCENT_LABEL.green;
  return (
    <div className="flex flex-col gap-space-4">
      <div className="text-label-xsmall font-semibold tracking-wider text-muted-foreground uppercase">
        Customize
      </div>

      <div className="flex items-start justify-between gap-space-3">
        <div className="flex min-w-px flex-1 flex-col gap-0.5">
          <span className="text-label-default text-foreground">Use brand colors</span>
          <span className="text-caption text-muted-foreground">{colorDesc}</span>
        </div>
        <Switch
          checked={config.useBrandColors}
          onCheckedChange={(checked) => onChange({ ...config, useBrandColors: checked })}
          label="Use brand colors"
          labelHidden
        />
      </div>

      <label className="flex flex-col gap-space-2">
        <div className="flex items-center justify-between text-label-default">
          <span className="text-foreground">Speed</span>
          <span className="text-mono-small text-muted-foreground tabular-nums">
            {config.speed}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={config.speed}
          aria-label="Speed"
          aria-valuetext={`${config.speed}%`}
          onChange={(event) => onChange({ ...config, speed: Number(event.target.value) })}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-muted accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>

      <label className="flex flex-col gap-space-2">
        <div className="flex items-center justify-between text-label-default">
          <span className="text-foreground">Intensity</span>
          <span className="text-mono-small text-muted-foreground tabular-nums">
            {config.intensity}%
          </span>
        </div>
        <input
          type="range"
          min={10}
          max={100}
          step={5}
          value={config.intensity}
          aria-label="Intensity"
          aria-valuetext={`${config.intensity}%`}
          onChange={(event) => onChange({ ...config, intensity: Number(event.target.value) })}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-muted accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>

      <div className="flex items-start justify-between gap-space-3">
        <div className="flex min-w-px flex-1 flex-col gap-0.5">
          <span className="text-label-default text-foreground">Pause when off screen</span>
          <span className="text-caption text-muted-foreground">
            Saves battery; resumes when the hero is visible.
          </span>
        </div>
        <Switch
          checked={config.pauseOffscreen}
          onCheckedChange={(checked) => onChange({ ...config, pauseOffscreen: checked })}
          label="Pause when off screen"
          labelHidden
        />
      </div>

      <div className="flex items-start gap-space-2-5 rounded-lg border border-border bg-surface-subtle p-space-3 text-caption text-muted-foreground">
        <span className="mt-0.5 shrink-0 text-muted-foreground">
          <Icon name="alert-circle" size={16} />
        </span>
        <span>Animations pause automatically for visitors who prefer reduced motion.</span>
      </div>
    </div>
  );
}

export type CoverPickerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeSlug: string;
  activeConfig: CoverBgConfigRow;
  initialView?: "picker" | "customize";
  accent?: ThemeAccent;
  onApply: (slug: string, config: CoverBgConfigRow) => void;
};

/**
 * Responsive Cover Background Picker (`PRO-033`, `PRO-034`, `PRO-035`):
 * - Desktop (`>= lg`): `Dialog / Cover background` `135:5256` (1160×780 max) with 4-col grid & 340px Details panel
 * - Mobile (`< lg`): `Mobile — Cover background` `135:6425` (2-col grid, scrollable chips, docked footer + Customize sheet)
 */
export function CoverPickerDialog({
  open,
  onOpenChange,
  activeSlug,
  activeConfig,
  initialView = "picker",
  accent,
  onApply,
}: CoverPickerDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <CoverPickerDialogBody
          key={`${activeSlug}-${initialView}`}
          onClose={() => onOpenChange(false)}
          activeSlug={activeSlug}
          activeConfig={activeConfig}
          initialView={initialView}
          accent={accent}
          onApply={onApply}
        />
      ) : null}
    </Dialog>
  );
}

function CoverPickerDialogBody({
  onClose,
  activeSlug,
  activeConfig,
  initialView,
  accent,
  onApply,
}: {
  onClose: () => void;
  activeSlug: string;
  activeConfig: CoverBgConfigRow;
  initialView: "picker" | "customize";
  accent?: ThemeAccent;
  onApply: (slug: string, config: CoverBgConfigRow) => void;
}) {
  const [selectedSlug, setSelectedSlug] = useState(activeSlug);
  const [draftConfig, setDraftConfig] = useState<CoverBgConfigRow>(activeConfig);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CoverBgCategory | "all">("all");
  const [interactiveOnly, setInteractiveOnly] = useState(false);
  const [mobileCustomizeOpen, setMobileCustomizeOpen] = useState(
    () => initialView === "customize" && typeof window !== "undefined" && window.innerWidth < 1024,
  );
  const [isAnimating, setIsAnimating] = useState(true);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COVER_BACKGROUNDS.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (interactiveOnly && !item.interactive) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.categoryTag.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [category, interactiveOnly, query]);

  const activeMeta = COVER_BG_BY_SLUG.get(activeSlug);
  const selectedMeta = COVER_BG_BY_SLUG.get(selectedSlug) ?? COVER_BACKGROUNDS[0]!;

  // `!` because DialogContent's own w-[440px] / gap / rounded / border / p-space-6 come later in the CSS.
  return (
    <DialogContent className="h-[100dvh] w-full! max-w-none! gap-0! overflow-hidden rounded-none! border-0! p-0! lg:h-[min(780px,92dvh)] lg:w-[min(1160px,calc(100vw-32px))]! lg:max-w-[1160px]! lg:rounded-2xl! lg:border! lg:border-border">
      {/* Desktop Header (135:5257) + Mobile App Bar (135:6426) */}
      <div className="flex shrink-0 items-center justify-between border-b border-border px-space-4 py-space-3 lg:border-b-0 lg:px-space-6 lg:pt-space-5 lg:pb-space-3">
        <div className="flex items-center gap-space-2 lg:flex-col lg:items-start lg:gap-space-1">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to profile"
            className="inline-flex size-11 items-center justify-center rounded-lg text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-focus lg:hidden"
          >
            <Icon name="arrow-left-01" size={20} />
          </button>
          <DialogTitle>
            <span className="text-heading-h4 text-foreground lg:hidden">Cover background</span>
            <span className="hidden lg:inline">Choose a cover background</span>
          </DialogTitle>
          <p className="hidden text-body-small text-foreground-secondary lg:block">
            64 animated backgrounds from React Bits. The one you apply becomes the hero cover —
            colors follow your brand.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close cover background picker"
          className="hidden size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-focus lg:inline-flex"
        >
          <Icon name="cancel-01" size={20} />
        </button>
      </div>

      {/* Toolbar: Search + Category Chips + Interactive filter */}
      <div className="flex shrink-0 flex-col gap-space-3 border-b border-border px-space-4 py-space-3 lg:flex-row lg:items-center lg:justify-between lg:px-space-6 lg:pt-0 lg:pb-space-4">
        <div className="w-full lg:w-[240px] lg:shrink-0">
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Search backgrounds..."
            aria-label="Search cover backgrounds"
          />
        </div>

        <div
          role="tablist"
          aria-label="Cover background categories"
          className="flex items-center gap-space-1-5 overflow-x-auto pb-1 lg:pb-0"
        >
          {COVER_BG_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat.id)}
                className={[
                  "inline-flex h-8 shrink-0 items-center gap-space-1-5 rounded-full border px-space-3 text-label-small transition-colors focus-visible:outline-none focus-visible:ring-focus",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground-secondary hover:bg-muted hover:text-foreground",
                ].join(" ")}
              >
                <span>{cat.label}</span>
                <span
                  className={
                    active
                      ? "text-caption text-primary-foreground/80 tabular-nums"
                      : "text-caption text-muted-foreground tabular-nums"
                  }
                >
                  {cat.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="hidden shrink-0 items-center gap-space-2 lg:flex">
          <Switch
            checked={interactiveOnly}
            onCheckedChange={setInteractiveOnly}
            label="Interactive only"
          />
        </div>
      </div>

      {/* Body: Grid + Right Details pane on Desktop */}
      <div className="flex min-h-px flex-1 overflow-hidden">
        <div className="flex-1 overflow-y-auto px-space-4 py-space-4 lg:px-space-6 lg:py-space-5">
          {filtered.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center gap-space-2 rounded-xl border border-dashed border-border text-center">
              <p className="text-label-strong text-foreground">No matching backgrounds</p>
              <p className="text-body-small text-muted-foreground">
                Try clearing your search or category filter.
              </p>
            </div>
          ) : (
            <div
              data-slot="cover-picker-grid"
              className="grid grid-cols-2 gap-space-3 lg:grid-cols-[repeat(4,minmax(0,176px))] lg:gap-x-space-4 lg:gap-y-space-5"
            >
              {filtered.map((item) => {
                const isActive = item.slug === activeSlug;
                const isSelected = item.slug === selectedSlug;
                return (
                  // Tile (135:5323 default, 135:5345 selected): radius-lg thumb, 1px border; selected 2px brand.
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => setSelectedSlug(item.slug)}
                    aria-label={item.name}
                    aria-pressed={isSelected}
                    data-slot="cover-picker-tile"
                    data-cover-slug={item.slug}
                    className="group flex min-w-0 flex-col gap-space-2 text-left focus-visible:outline-none"
                  >
                    <div
                      data-slot="cover-picker-thumb"
                      className={[
                        "relative w-full overflow-hidden rounded-lg border bg-[#09090b] group-focus-visible:ring-focus",
                        isSelected
                          ? "border-2 border-brand"
                          : "border-border group-hover:border-border-strong",
                      ].join(" ")}
                    >
                      {/* Figma draws the 16:9 art at the tile's full width inside the border (176×99 in a 176×101 thumb). */}
                      <div
                        className={
                          isSelected
                            ? "aspect-[16/9] w-[calc(100%+4px)]"
                            : "aspect-[16/9] w-[calc(100%+2px)]"
                        }
                      >
                        <CoverThumbnail slug={item.slug} />
                      </div>
                      {isActive ? (
                        <span
                          data-slot="cover-picker-active"
                          className="absolute top-[7px] left-[7px] inline-flex items-center gap-1 rounded-full bg-background py-0.5 pr-2 pl-1.5 text-caption leading-4 text-foreground"
                        >
                          <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
                          <span>Active</span>
                        </span>
                      ) : null}
                      {isSelected ? (
                        <span
                          aria-hidden="true"
                          data-slot="cover-picker-check"
                          className="absolute top-1.5 right-1.5 inline-flex size-[22px] items-center justify-center rounded-full bg-brand text-brand-foreground"
                        >
                          <Icon name="tick-02" size={14} />
                        </span>
                      ) : null}
                    </div>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span
                        data-slot="cover-picker-tile-name"
                        className={[
                          "truncate text-foreground",
                          isSelected ? "text-label-strong" : "text-label-small",
                        ].join(" ")}
                      >
                        {item.name}
                      </span>
                      <span
                        data-slot="cover-picker-tile-tag"
                        className="truncate text-caption text-muted-foreground"
                      >
                        {item.categoryTag}
                        {item.interactive ? " · Interactive" : ""}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          <p className="mt-space-4 text-caption text-muted-foreground">
            Showing {filtered.length} of {COVER_BACKGROUNDS.length} backgrounds
          </p>
        </div>

        {/* Desktop Details Panel (135:6167) */}
        <aside className="hidden w-[340px] shrink-0 flex-col gap-space-4 overflow-y-auto border-l border-border p-space-5 lg:flex">
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-border bg-[#09090b]">
            <CoverBackgroundCanvas
              slug={selectedMeta.slug}
              config={draftConfig}
              accent={accent}
              onMotionChange={setIsAnimating}
              className="size-full"
            />
            <span className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-background/90 px-2.5 py-1 text-label-badge-small text-foreground shadow-xs backdrop-blur-xs">
              <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
              <span>{isAnimating ? "Live preview · animating" : "Live preview · paused"}</span>
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <h3 className="text-heading-h4 text-foreground">{selectedMeta.name}</h3>
            <p className="text-body-small text-foreground-secondary">
              {selectedMeta.description} {selectedMeta.categoryTag}.
            </p>
          </div>

          <hr className="border-border" />

          <CustomizeControls config={draftConfig} onChange={setDraftConfig} accent={accent} />
        </aside>
      </div>

      {/* Footer (135:6219 desktop / 135:6886 mobile) */}
      <div className="flex shrink-0 flex-col gap-space-3 border-t border-border bg-background px-space-4 py-space-3 lg:flex-row lg:items-center lg:justify-between lg:px-space-6 lg:py-space-4">
        <div className="flex items-center gap-space-1-5 text-caption text-muted-foreground">
          <span className="size-2 shrink-0 rounded-full bg-success" aria-hidden="true" />
          <span>
            Active now:{" "}
            <strong className="text-foreground">{activeMeta?.name ?? activeSlug}</strong>
            <span className="lg:hidden"> · selected: {selectedMeta.name}</span>
          </span>
        </div>

        <div className="flex items-center gap-space-2">
          <Button
            variant="outline"
            onClick={() => setMobileCustomizeOpen(true)}
            className="flex-1 lg:hidden"
          >
            Customize
          </Button>
          <Button variant="outline" onClick={onClose} className="hidden lg:inline-flex">
            Cancel
          </Button>
          <Button
            onClick={() => {
              onApply(selectedMeta.slug, draftConfig);
              onClose();
            }}
            className="flex-1 lg:flex-none"
          >
            Apply {selectedMeta.name}
          </Button>
        </div>
      </div>

      {/* Mobile Customize Sheet */}
      <Sheet open={mobileCustomizeOpen} onOpenChange={setMobileCustomizeOpen}>
        <BottomSheet
          title={selectedMeta.name}
          subtitle={`${selectedMeta.categoryTag} · Customize animation`}
        >
          <div className="flex flex-col gap-space-4 px-space-4 pb-space-4">
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-border bg-[#09090b]">
              <CoverBackgroundCanvas
                slug={selectedMeta.slug}
                config={draftConfig}
                accent={accent}
                className="size-full"
              />
            </div>
            <CustomizeControls config={draftConfig} onChange={setDraftConfig} accent={accent} />
          </div>
        </BottomSheet>
      </Sheet>
    </DialogContent>
  );
}
