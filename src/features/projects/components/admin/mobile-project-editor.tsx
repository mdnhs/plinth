// client: the mobile edit screen's parts (status, Basics with the cover, Summary, Gallery) and the docked action bar (PRJ-052)
"use client";

import {
  MobileGallery,
  MobileGroupLabel,
  type GalleryEditor,
} from "@/features/content-editor/client";
import type { GalleryItemRow } from "@/server/db/schema";
import { MobileActionBar } from "@/shared/ui/admin/mobile-action-bar";
import type { AdminSaveBarState } from "@/shared/ui/admin/save-bar";
import { Input } from "@/shared/ui/input";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Textarea } from "@/shared/ui/textarea";
import { PROJECT_LIMITS, type ProjectStatus } from "../../schemas/project";
import type { EditorFields } from "./basics-card";
import { CoverField, type CoverFieldProps } from "./cover-field";
import { CoverPatternField } from "./cover-pattern-field";

const MOBILE_CARD = "flex flex-col gap-space-4 rounded-xl border border-border bg-card p-space-4";

export type MobileProjectEditorProps = EditorFields & {
  /** The page h1 for screen readers (the shell's app bar shows the title). */
  title: string;
  status: ProjectStatus;
  /** The desktop header meta, used as the draft copy. */
  statusMeta: string;
  cover: CoverFieldProps;
  gallery: {
    items: GalleryItemRow[];
    onChange: (gallery: GalleryItemRow[]) => void;
    publicBaseUrl: string | null;
    disabled: boolean;
    editor: GalleryEditor;
  };
  bar: {
    state: AdminSaveBarState;
    dirtyCount: number;
    savedDetail?: string;
    disabled: boolean;
    onDiscard?: () => void;
    onSaveDraft: () => void;
    onPublish: () => void;
  };
};

/**
 * Mobile — Edit project (PRJ-052; undrawn, OD-144: the Experience edit `109:4940` and gallery `2062:13710` looks), on
 * the same editor state as the desktop cards: the status row (`109:4957` look), BASICS (card padding 16, gap 16:
 * Project name, Your role, Year, Live site and the cover row), SUMMARY ("Shown on the card", `N / 180`, "Keep it to 2
 * lines."), GALLERY and the Mobile Action Bar docked at the bottom (`109:4927`, Discard link OD-92). The remaining
 * desktop cards follow below, single column (OD-93).
 */
export function MobileProjectEditor({
  title,
  value,
  update,
  errors,
  validate,
  status,
  statusMeta,
  cover,
  gallery,
  bar,
}: MobileProjectEditorProps) {
  return (
    <div data-testid="project-mobile-editor" className="flex flex-col gap-space-4">
      <h1 className="sr-only">{title}</h1>
      <div
        data-testid="project-mobile-status"
        data-slot="project-mobile-status"
        className="flex items-center gap-space-2 pl-space-1"
      >
        <StatusBadge status={status} />
        <span className="min-w-px truncate text-caption leading-4 text-muted-foreground">
          {status === "published" ? "Live · edits stay private until you publish" : statusMeta}
        </span>
      </div>

      <div
        role="group"
        aria-labelledby="project-mobile-basics-label"
        className="flex flex-col gap-space-4"
      >
        <MobileGroupLabel slotPrefix="project" id="project-mobile-basics-label">
          Basics
        </MobileGroupLabel>
        <div data-testid="project-mobile-basics" className={MOBILE_CARD}>
          <Input
            label="Project name"
            value={value.name}
            maxLength={PROJECT_LIMITS.name}
            error={errors.name}
            onChange={(e) => update({ name: e.target.value })}
            onBlur={() => validate("name")}
          />
          <Input
            label="Your role"
            value={value.role}
            maxLength={PROJECT_LIMITS.role}
            error={errors.role}
            onChange={(e) => update({ role: e.target.value })}
            onBlur={() => validate("role")}
          />
          <Input
            label="Year"
            inputMode="numeric"
            leadingIcon="calendar-03"
            placeholder="2025"
            maxLength={4}
            value={value.year === null ? "" : String(value.year)}
            error={errors.year}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
              update({ year: digits ? Number(digits) : null });
            }}
            onBlur={() => validate("year")}
          />
          <Input
            label="Live site"
            type="url"
            leadingIcon="globe-02"
            placeholder="https://"
            value={value.liveUrl ?? ""}
            error={errors.liveUrl}
            onChange={(e) => update({ liveUrl: e.target.value || null })}
            onBlur={() => validate("liveUrl")}
          />
          <CoverField {...cover} compact />
          <CoverPatternField
            value={value.coverPattern}
            compact
            onChange={(coverPattern) => update({ coverPattern })}
          />
        </div>
      </div>

      <div
        role="group"
        aria-labelledby="project-mobile-summary-label"
        className="flex flex-col gap-space-4"
      >
        <MobileGroupLabel slotPrefix="project" id="project-mobile-summary-label">
          Summary
        </MobileGroupLabel>
        <div data-testid="project-mobile-summary" className={MOBILE_CARD}>
          <Textarea
            label="Shown on the card"
            value={value.summary}
            error={errors.summary}
            counter={`${value.summary.length} / ${PROJECT_LIMITS.summary}`}
            helper="Keep it to 2 lines."
            onChange={(e) => update({ summary: e.target.value })}
            onBlur={() => validate("summary")}
          />
        </div>
      </div>

      <MobileGallery
        slotPrefix="project"
        gallery={gallery.items}
        onChange={gallery.onChange}
        publicBaseUrl={gallery.publicBaseUrl}
        disabled={gallery.disabled}
        editor={gallery.editor}
      />

      {/* Mobile Action Bar 109:4927, docked where the tab bar was (the editor hides it, PRJ-052). */}
      <div
        data-testid="project-mobile-action-bar"
        className="fixed inset-x-0 bottom-0 z-30 lg:hidden"
      >
        <MobileActionBar
          state={bar.state}
          dirtyCount={bar.dirtyCount}
          savedDetail={bar.savedDetail}
          disabled={bar.disabled}
          onDiscard={bar.onDiscard}
          onSaveDraft={bar.onSaveDraft}
          onPublish={bar.onPublish}
        />
      </div>
    </div>
  );
}
