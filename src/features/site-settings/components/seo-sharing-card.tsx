// client: SEO & sharing card with counters, live social card preview, R2 OG image upload and PATCH save
"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  adminFetch,
  showApiErrorToast,
  useOnline,
  useUnsavedChanges,
} from "@/features/admin-shell/client";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { toast } from "@/shared/ui/toast";
import type { SiteSettings } from "../schemas/settings";
import { SettingsCard } from "./settings-card-shell";

const MAX_META_TITLE = 60;
const MAX_META_DESCRIPTION = 160;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export type SeoSharingCardProps = {
  settings: SiteSettings;
  siteDomain: string;
  onSaved: (next: SiteSettings) => void;
};

/**
 * Settings › SEO & sharing card (`SET-035..038`, Figma `99:3628`): meta title + description with
 * live counters, live social share preview card, R2 presigned cover upload, and `Save SEO`.
 */
export function SeoSharingCard({ settings, siteDomain, onSaved }: SeoSharingCardProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  const [metaTitle, setMetaTitle] = useState(settings.seo.metaTitle ?? "");
  const [description, setDescription] = useState(settings.description);
  const [ogImageKey, setOgImageKey] = useState<string | null>(settings.seo.ogImageKey);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ metaTitle?: string; description?: string }>({});

  const online = useOnline();
  const dirty =
    metaTitle.trim() !== (settings.seo.metaTitle ?? "").trim() ||
    description.trim() !== settings.description.trim() ||
    ogImageKey !== settings.seo.ogImageKey;

  const titleError =
    metaTitle.trim().length > MAX_META_TITLE
      ? `Keep meta title under ${MAX_META_TITLE} characters.`
      : errors.metaTitle;
  const descError =
    description.trim().length > MAX_META_DESCRIPTION
      ? `Keep meta description under ${MAX_META_DESCRIPTION} characters.`
      : errors.description;
  const valid =
    metaTitle.trim().length <= MAX_META_TITLE &&
    description.trim().length <= MAX_META_DESCRIPTION;

  useEffect(() => {
    useUnsavedChanges.getState().register("settings:seo", { dirtyCount: dirty ? 1 : 0 });
  }, [dirty]);

  useEffect(() => {
    return () => {
      useUnsavedChanges.getState().unregister("settings:seo");
    };
  }, []);

  const effectivePreviewImage =
    previewUrl ??
    (ogImageKey && settings.storage.publicBaseUrl
      ? `${settings.storage.publicBaseUrl.replace(/\/+$/, "")}/${ogImageKey}`
      : null);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ACCEPTED_TYPES.includes(file.type)) {
      toast({
        type: "error",
        title: "Unsupported file format",
        description: "Choose a JPEG, PNG, WebP or AVIF image.",
      });
      return;
    }

    setUploading(true);
    const presign = await adminFetch<{
      key: string;
      url: string;
      headers: Record<string, string>;
    }>("/api/admin/storage/presign", {
      method: "POST",
      json: { contentType: file.type, size: file.size },
    });

    if (!presign.ok) {
      setUploading(false);
      if (presign.kind === "error" && presign.code === "storage_not_configured") {
        toast({
          type: "error",
          title: "Storage is not configured",
          description: "Save and test your R2 bucket settings below before uploading images.",
          action: {
            label: "Configure storage",
            onClick: () => document.getElementById("storage")?.scrollIntoView({ behavior: "smooth" }),
          },
        });
        return;
      }
      showApiErrorToast(presign);
      return;
    }

    try {
      const putRes = await fetch(presign.data.url, {
        method: "PUT",
        headers: presign.data.headers,
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(`Upload failed (${putRes.status})`);
      }
      setOgImageKey(presign.data.key);
      setPreviewUrl(URL.createObjectURL(file));
      toast({ type: "info", title: "Image uploaded", description: "Click Save SEO to apply it." });
    } catch {
      toast({
        type: "error",
        title: "Image upload failed",
        description: "Check your bucket CORS configuration and connection.",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || saving) return;

    setSaving(true);
    setErrors({});
    const trimmedTitle = metaTitle.trim();
    const trimmedDesc = description.trim();

    const res = await adminFetch<SiteSettings>("/api/admin/settings", {
      method: "PATCH",
      json: {
        version: settings.version,
        description: trimmedDesc,
        seo: {
          metaTitle: trimmedTitle ? trimmedTitle : null,
          ogImageKey,
        },
      },
    });
    setSaving(false);

    if (res.ok) {
      setMetaTitle(res.data.seo.metaTitle ?? "");
      setDescription(res.data.description);
      setOgImageKey(res.data.seo.ogImageKey);
      onSaved(res.data);
      toast({ type: "success", title: "SEO settings saved" });
      return;
    }

    if (res.kind === "validation") {
      setErrors({
        metaTitle: res.fieldErrors["seo.metaTitle"],
        description: res.fieldErrors.description,
      });
      return;
    }

    showApiErrorToast(res);
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <SettingsCard
        id="seo"
        title="SEO & sharing"
        description="How your site looks in Google and when someone shares the link."
        footer={
          <Button
            type="submit"
            variant="primary"
            disabled={!online || !dirty || !valid || saving || uploading}
          >
            {saving ? "Saving…" : "Save SEO"}
          </Button>
        }
      >
        <div className="grid items-start gap-space-6 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex flex-col gap-space-4">
            <Input
              label="Meta title"
              name="metaTitle"
              placeholder={settings.title}
              counter={`${metaTitle.length} / ${MAX_META_TITLE}`}
              value={metaTitle}
              error={titleError}
              disabled={saving}
              onChange={(e) => {
                setMetaTitle(e.target.value);
                if (errors.metaTitle) setErrors((prev) => ({ ...prev, metaTitle: undefined }));
              }}
            />

            <Textarea
              label="Meta description"
              name="metaDescription"
              rows={4}
              counter={`${description.length} / ${MAX_META_DESCRIPTION}`}
              helper="Leave empty to use your hero bio."
              value={description}
              error={descError}
              disabled={saving}
              onChange={(e) => {
                setDescription(e.target.value);
                if (errors.description) setErrors((prev) => ({ ...prev, description: undefined }));
              }}
            />
          </div>

          <div className="flex flex-col gap-space-3">
            <p className="text-label-small text-foreground">Share preview</p>

            <div
              data-slot="seo-share-preview"
              className="overflow-hidden rounded-lg border border-border bg-background"
            >
              {effectivePreviewImage ? (
                /* Arbitrary owner-configured CDN URL, rendered natively without next/image remotePatterns locks */
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={effectivePreviewImage}
                  alt="Social share preview"
                  className="h-[150px] w-full object-cover"
                />
              ) : (
                <div className="relative flex h-[150px] flex-col justify-end overflow-hidden bg-[#efeff1] p-space-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/design-system/og-bg.png"
                    alt=""
                    className="pointer-events-none absolute inset-0 size-full object-cover"
                  />
                  <p className="relative truncate font-display text-lg font-semibold text-[#09090b]">
                    {settings.title}
                  </p>
                  <p className="relative truncate text-caption text-[#63636b]">
                    {description.trim() || "Portfolio & Case Studies"}
                  </p>
                </div>
              )}
              <div className="border-t border-border bg-surface-subtle p-space-3">
                <p className="text-mono-xsmall tracking-wider text-muted-foreground uppercase">
                  {siteDomain}
                </p>
                <p className="mt-space-0-5 truncate text-label-small text-foreground">
                  {metaTitle.trim() || settings.title}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-space-3">
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPTED_TYPES.join(",")}
                className="sr-only"
                aria-label="Upload social share image"
                onChange={handleFileChange}
              />
              <Button
                type="button"
                variant="outline"
                leadingIcon="upload-04"
                disabled={uploading || saving}
                onClick={() => fileRef.current?.click()}
              >
                {uploading ? "Uploading…" : "Replace image"}
              </Button>
              <span className="text-caption text-muted-foreground">1200 × 630</span>
            </div>
          </div>
        </div>
      </SettingsCard>
    </form>
  );
}
