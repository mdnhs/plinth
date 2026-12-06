// client: the Projects fields of the kit's Search & sharing card (PRJ-041, OD-114)
"use client";

import { SharingCard as KitSharingCard } from "@/features/content-editor/client";
import { metaTitlePlaceholder } from "../../lib/admin";
import { projectMeta } from "../../lib/format";
import { PROJECT_LIMITS } from "../../schemas/project";
import type { EditorFields } from "./basics-card";

/** Search & sharing card `2093:16938` (PRJ-041). */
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
  const placeholder = metaTitlePlaceholder(value.name, value.summary, ownerName);
  return (
    <KitSharingCard
      slotPrefix="project"
      metaTitle={value.metaTitle}
      metaDescription={value.metaDescription}
      placeholderTitle={placeholder}
      placeholderDescription={value.summary}
      descriptionHelper="Leave empty to use the summary."
      limits={PROJECT_LIMITS}
      errors={errors}
      onChange={update}
      onBlur={validate}
      ogPreview={{
        host: `${siteHost}/projects`,
        title: value.metaTitle.trim() || placeholder || "Untitled project",
        imageUrl: ogImageUrl,
        fallbackTitle: value.name || "Project",
        fallbackMeta: [value.category.trim(), projectMeta(value)].filter(Boolean).join(" · "),
      }}
      uploading={uploading}
      disabled={disabled}
      onReplaceImage={onPickImage}
    />
  );
}
