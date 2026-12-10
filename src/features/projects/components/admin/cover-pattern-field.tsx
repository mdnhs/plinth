// client: hover background pattern picker row and modal for project create/edit
"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import {
  PROJECT_PATTERNS,
  findProjectPattern,
  type ProjectPatternSlug,
} from "@/shared/lib/project-patterns";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/shared/ui/dialog";
import { Icon } from "@/shared/ui/icon/icon";
import { SearchField } from "@/shared/ui/search-field";

const DEFAULT_WAVE_SRC = "/design-system/project-wave.jpg";

export type CoverPatternFieldProps = {
  value: string | null;
  compact?: boolean;
  onChange: (slug: ProjectPatternSlug | null) => void;
};

/**
 * Hover background pattern row in Project Basics (desktop & mobile).
 * Lets the admin add, change, or reset the 40 SVG card hover patterns.
 */
export function CoverPatternField({ value, compact = false, onChange }: CoverPatternFieldProps) {
  const [open, setOpen] = useState(false);
  const active = findProjectPattern(value);
  const thumbSrc = active?.src ?? DEFAULT_WAVE_SRC;
  const isSvg = thumbSrc.endsWith(".svg");

  const actions = (
    <>
      {active ? (
        <Button
          variant="ghost"
          onClick={() => onChange(null)}
          className={compact ? "min-h-11" : undefined}
        >
          Remove
        </Button>
      ) : null}
      <Button
        variant="outline"
        leadingIcon="layers-01"
        className={compact ? "min-h-11" : undefined}
        onClick={() => setOpen(true)}
      >
        {active ? "Change" : "Choose"}
      </Button>
    </>
  );

  return (
    <>
      <div
        data-testid="project-pattern-row"
        data-slot="project-pattern-row"
        className={`flex items-center gap-space-4 rounded-lg border border-dashed border-border px-space-4 py-space-3-5 ${compact ? "flex-wrap" : ""}`}
      >
        <span
          data-slot="project-pattern-thumb"
          className="relative flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-border bg-muted text-muted-foreground"
        >
          <Image
            src={thumbSrc}
            alt={active ? `${active.name} pattern` : "Default wave pattern"}
            width={96}
            height={64}
            unoptimized={isSvg}
            className="size-full object-cover"
          />
        </span>
        <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
          <span className="truncate text-label-small leading-[18px] text-foreground">
            {active ? active.name : "Default hover background"}
          </span>
          <span className="text-caption leading-4 text-muted-foreground">
            Hover background on the project card. Choose from 40 vector patterns.
          </span>
        </div>
        {compact ? (
          <div data-slot="project-pattern-actions" className="flex w-full justify-end gap-space-2">
            {actions}
          </div>
        ) : (
          actions
        )}
      </div>

      <CoverPatternPickerDialog
        open={open}
        onOpenChange={setOpen}
        activeSlug={active?.slug ?? null}
        onApply={(slug) => {
          onChange(slug);
          setOpen(false);
        }}
      />
    </>
  );
}

export type CoverPatternPickerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeSlug: string | null;
  onApply: (slug: ProjectPatternSlug | null) => void;
};

export function CoverPatternPickerDialog({
  open,
  onOpenChange,
  activeSlug,
  onApply,
}: CoverPatternPickerDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <CoverPatternPickerBody
          key={activeSlug ?? "default"}
          activeSlug={activeSlug}
          onClose={() => onOpenChange(false)}
          onApply={onApply}
        />
      ) : null}
    </Dialog>
  );
}

function CoverPatternPickerBody({
  activeSlug,
  onClose,
  onApply,
}: {
  activeSlug: string | null;
  onClose: () => void;
  onApply: (slug: ProjectPatternSlug | null) => void;
}) {
  const [selected, setSelected] = useState<ProjectPatternSlug | null>(
    (findProjectPattern(activeSlug)?.slug as ProjectPatternSlug | undefined) ?? null,
  );
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PROJECT_PATTERNS;
    return PROJECT_PATTERNS.filter(
      (item) => item.name.toLowerCase().includes(q) || item.slug.includes(q),
    );
  }, [query]);

  return (
    <DialogContent className="flex h-[100dvh] w-full! max-w-none! flex-col gap-0! overflow-hidden rounded-none! border-0! p-0! lg:h-[min(740px,90dvh)] lg:w-[min(960px,calc(100vw-32px))]! lg:max-w-[960px]! lg:rounded-2xl! lg:border! lg:border-border">
      <div className="flex shrink-0 items-center justify-between gap-space-4 border-b border-border px-space-4 py-space-3 lg:px-space-6 lg:py-space-4">
        <div className="flex items-center gap-space-2 lg:flex-col lg:items-start lg:gap-space-0-5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pattern picker"
            className="inline-flex size-11 items-center justify-center rounded-lg text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-focus lg:hidden"
          >
            <Icon name="arrow-left-01" size={20} />
          </button>
          <DialogTitle>Choose card hover background</DialogTitle>
          <p className="hidden text-body-small text-foreground-secondary lg:block">
            40 vector SVG patterns shown when visitors hover or focus this project card.
          </p>
        </div>
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search patterns…"
          aria-label="Search patterns"
          className="w-44 sm:w-64"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-space-4 lg:p-space-6">
        {filtered.length === 0 ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-space-2 text-center">
            <p className="text-label-default text-foreground">No matching patterns</p>
            <p className="text-caption text-muted-foreground">Try a different search term.</p>
          </div>
        ) : (
          <div
            data-slot="project-pattern-grid"
            className="grid grid-cols-2 gap-space-3 sm:grid-cols-3 lg:grid-cols-4"
          >
            {filtered.map((item) => {
              const isSelected = selected === item.slug;
              return (
                <button
                  key={item.slug}
                  type="button"
                  aria-pressed={isSelected}
                  data-slot="project-pattern-option"
                  data-pattern={item.slug}
                  onClick={() => setSelected(item.slug)}
                  className={`group flex flex-col overflow-hidden rounded-xl border text-left transition outline-none focus-visible:ring-focus ${
                    isSelected
                      ? "border-brand bg-brand-subtle/40 ring-2 ring-brand/30"
                      : "border-border bg-card hover:border-ring"
                  }`}
                >
                  <div className="relative aspect-[3/2] w-full overflow-hidden bg-muted">
                    <Image
                      src={item.src}
                      alt=""
                      width={300}
                      height={200}
                      unoptimized
                      className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    {isSelected ? (
                      <span className="absolute top-space-2 right-space-2 inline-flex size-6 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-xs">
                        <Icon name="tick-02" size={14} />
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between gap-space-2 px-space-3 py-space-2">
                    <span className="truncate text-label-small text-foreground">{item.name}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-space-3 border-t border-border bg-card px-space-4 py-space-3 lg:px-space-6 lg:py-space-4">
        <Button variant="ghost" onClick={() => onApply(null)}>
          Use default
        </Button>
        <div className="flex items-center gap-space-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => onApply(selected)}>
            Apply
          </Button>
        </div>
      </div>
    </DialogContent>
  );
}
