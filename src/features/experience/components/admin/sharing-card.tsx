// client: the Experience fields of the kit's Search & sharing card (EXP-039, OD-114)
"use client";

import { SharingCard as KitSharingCard } from "@/features/content-editor/client";
import { metaTitlePlaceholder } from "../../lib/admin";
import { formatMonth } from "../../lib/period";
import { EXPERIENCE_LIMITS } from "../../schemas/experience";
import type { EditorFields } from "./basics-card";

/** Search & sharing card `2093:16885` (EXP-039). */
export function SharingCard({
  value,
  update,
  errors,
  validate,
  siteHost,
  ownerName,
  ogImageUrl,
  uploading,
  disabled,
  onPickImage,
}: EditorFields & {
  siteHost: string;
  ownerName: string;
  ogImageUrl: string | null;
  uploading: boolean;
  disabled: boolean;
  onPickImage: (file: File) => void;
}) {
  const shownTitle =
    value.metaTitle.trim() || [value.role, value.company].filter(Boolean).join(" at ");
  const year = value.startMonth ? formatMonth(value.startMonth).split(" ")[1] : null;
  const end =
    value.isCurrent || !value.endMonth ? "Present" : formatMonth(value.endMonth).split(" ")[1];
  return (
    <KitSharingCard
      slotPrefix="experience"
      metaTitle={value.metaTitle}
      metaDescription={value.metaDescription}
      placeholderTitle={metaTitlePlaceholder(value.role, value.company, ownerName)}
      placeholderDescription={value.summary}
      descriptionHelper="Leave empty to use the summary."
      limits={EXPERIENCE_LIMITS}
      errors={errors}
      onChange={update}
      onBlur={validate}
      ogPreview={{
        host: `${siteHost}/experience`,
        title: shownTitle || "Untitled role",
        imageUrl: ogImageUrl,
        fallbackTitle: value.role || "Role",
        fallbackMeta: [value.company, year ? `${year} – ${end}` : null].filter(Boolean).join(" · "),
      }}
      uploading={uploading}
      disabled={disabled}
      onReplaceImage={onPickImage}
    />
  );
}
