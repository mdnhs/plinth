// client: the mobile edit screen's drawn parts (status, Basics, Summary, Gallery) and the docked action bar (EXP-052)
"use client";

import {
  MobileGallery,
  MobileGroupLabel,
  type GalleryEditor,
} from "@/features/content-editor/client";
import type { ExperienceGalleryItemRow } from "@/server/db/schema";
import { MobileActionBar } from "@/shared/ui/admin/mobile-action-bar";
import type { AdminSaveBarState } from "@/shared/ui/admin/save-bar";
import { Input } from "@/shared/ui/input";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import { EXPERIENCE_LIMITS, type ExperienceStatus } from "../../schemas/experience";
import type { EditorFields } from "./basics-card";

const MOBILE_CARD = "flex flex-col gap-space-4 rounded-xl border border-border bg-card p-space-4";

export type MobileExperienceEditorProps = EditorFields & {
  /** The page h1 for screen readers (the shell's app bar shows the title). */
  title: string;
  status: ExperienceStatus;
  /** The desktop header meta, used as the draft copy (OD-121). */
  statusMeta: string;
  gallery: {
    items: ExperienceGalleryItemRow[];
    onChange: (gallery: ExperienceGalleryItemRow[]) => void;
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
 * Mobile — Edit experience `109:4940` and `· Gallery` `2062:13710` (EXP-052, EXP-053), on the same editor state as
 * the desktop cards: the status row (`109:4957`), BASICS (`109:4964`: Role, Company, Start / End, the current
 * switch; card padding 16, gap 16, dates gap 10), SUMMARY (`109:5039`: "Shown on the card", `N / 180`, "Keep it to 2
 * lines."), GALLERY and the Mobile Action Bar docked at the bottom (`109:4927`; Discard link OD-92). The "Details,
 * skills & logo … we'll email you a link" row is not rendered (OD-93): the remaining desktop cards follow below.
 */
export function MobileExperienceEditor({
  title,
  value,
  update,
  errors,
  validate,
  status,
  statusMeta,
  gallery,
  bar,
}: MobileExperienceEditorProps) {
  return (
    <div data-testid="experience-mobile-editor" className="flex flex-col gap-space-4">
      <h1 className="sr-only">{title}</h1>
      <div
        data-testid="experience-mobile-status"
        data-slot="experience-mobile-status"
        className="flex items-center gap-space-2 pl-space-1"
      >
        <StatusBadge status={status} />
        <span className="min-w-px truncate text-caption leading-4 text-muted-foreground">
          {status === "published" ? "Live · edits stay private until you publish" : statusMeta}
        </span>
      </div>

      <div
        role="group"
        aria-labelledby="experience-mobile-basics-label"
        className="flex flex-col gap-space-4"
      >
        <MobileGroupLabel slotPrefix="experience" id="experience-mobile-basics-label">
          Basics
        </MobileGroupLabel>
        <div data-testid="experience-mobile-basics" className={MOBILE_CARD}>
          <Input
            label="Role"
            value={value.role}
            error={errors.role}
            onChange={(e) => update({ role: e.target.value })}
            onBlur={() => validate("role")}
          />
          <Input
            label="Company"
            value={value.company}
            error={errors.company}
            onChange={(e) => update({ company: e.target.value })}
            onBlur={() => validate("company")}
          />
          <div
            data-slot="experience-mobile-dates"
            className="grid grid-cols-2 items-start gap-space-2-5"
          >
            <Input
              label="Start"
              type="month"
              leadingIcon="calendar-03"
              value={value.startMonth ?? ""}
              error={errors.startMonth}
              onChange={(e) => update({ startMonth: e.target.value || null })}
              onBlur={() => validate("startMonth")}
              className="[&::-webkit-calendar-picker-indicator]:opacity-0"
            />
            {value.isCurrent ? (
              <Input label="End" leadingIcon="calendar-03" value="Present" disabled readOnly />
            ) : (
              <Input
                label="End"
                type="month"
                leadingIcon="calendar-03"
                value={value.endMonth ?? ""}
                error={errors.endMonth}
                onChange={(e) => update({ endMonth: e.target.value || null })}
                onBlur={() => validate("endMonth")}
                className="[&::-webkit-calendar-picker-indicator]:opacity-0"
              />
            )}
          </div>
          {/* Toggle / Current 109:5031: gap 12, Label/Small + Caption stack, Switch. */}
          <div data-slot="experience-mobile-toggle" className="flex items-center gap-space-3">
            <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
              <span className="text-label-small leading-[18px] text-foreground" aria-hidden="true">
                I currently work here
              </span>
              <span className="text-caption leading-4 text-muted-foreground">
                Shows “Present” in green
              </span>
            </div>
            <Switch
              label="I currently work here"
              labelHidden
              expandedTouchTarget
              checked={value.isCurrent}
              onCheckedChange={(checked) =>
                update(checked ? { isCurrent: true, endMonth: null } : { isCurrent: false })
              }
            />
          </div>
        </div>
      </div>

      <div
        role="group"
        aria-labelledby="experience-mobile-summary-label"
        className="flex flex-col gap-space-4"
      >
        <MobileGroupLabel slotPrefix="experience" id="experience-mobile-summary-label">
          Summary
        </MobileGroupLabel>
        <div data-testid="experience-mobile-summary" className={MOBILE_CARD}>
          <Textarea
            label="Shown on the card"
            value={value.summary}
            error={errors.summary}
            counter={`${value.summary.length} / ${EXPERIENCE_LIMITS.summary}`}
            helper="Keep it to 2 lines."
            onChange={(e) => update({ summary: e.target.value })}
            onBlur={() => validate("summary")}
          />
        </div>
      </div>

      <MobileGallery
        slotPrefix="experience"
        gallery={gallery.items}
        onChange={gallery.onChange}
        publicBaseUrl={gallery.publicBaseUrl}
        disabled={gallery.disabled}
        editor={gallery.editor}
      />

      {/* Mobile Action Bar 109:4927, docked where the tab bar was (the editor hides it, EXP-052). */}
      <div
        data-testid="experience-mobile-action-bar"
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
