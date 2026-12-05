// client: /admin/profile two-column Figma editor (96:2488) with live previews, R2 uploads & SaveBar
"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  AdminFloatingBar,
  DiscardDraftDialog,
  adminFetch,
  showApiErrorToast,
  useOnline,
  useUnsavedChanges,
} from "@/features/admin-shell/client";
import { COVER_BG_BY_SLUG, CoverThumbnail } from "@/features/cover-backgrounds";
import { CoverPickerDialog } from "@/features/cover-backgrounds/client";
import { r2ImageLoader } from "@/shared/lib/r2-image-loader";
import type { ThemeAccent } from "@/shared/lib/theme";
import { AdminSaveBar, type AdminSaveBarState } from "@/shared/ui/admin/save-bar";
import { MobileActionBar } from "@/shared/ui/admin/mobile-action-bar";
import { initialsOf } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import { toast } from "@/shared/ui/toast";
import {
  profileEditableSchema,
  type AdminProfileState,
  type ProfileEditable,
} from "../schemas/profile";
import { ProfilePreviews } from "./profile-previews";
import { ProfileStatusPill } from "./profile-status-pill";
import { SocialLinksEditor } from "./social-links-editor";

const TRACKED_KEYS: readonly (keyof ProfileEditable)[] = [
  "fullName",
  "location",
  "headline",
  "tagline",
  "bio",
  "avatarKey",
  "resumeKey",
  "primaryCtaLabel",
  "secondaryCtaLabel",
  "coverBgKey",
  "coverBgConfig",
  "showStatusBadge",
  "openToWork",
  "socialLinks",
];

function countDirtyFields(current: ProfileEditable, baseline: ProfileEditable): number {
  let count = 0;
  for (const key of TRACKED_KEYS) {
    if (JSON.stringify(current[key]) !== JSON.stringify(baseline[key])) {
      count += 1;
    }
  }
  return count;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "PDF";
  if (bytes < 1024) return `${bytes} B`;
  const kb = Math.round(bytes / 1024);
  if (kb < 1024) return `${kb} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export type ProfileEditorProps = {
  initialState: AdminProfileState;
  siteHost: string;
  accent?: ThemeAccent;
};

/**
 * Interactive `/admin/profile` workspace (`PRO-020..PRO-027`, Figma `96:2488`).
 * Connects Identity/Bio/Buttons & links cards, Cover Background modal (`135:5256`/`135:6425`),
 * R2 Sharp avatar & PDF resume uploads, sticky previews (`96:2911`), and draft/publish SaveBar.
 */
export function ProfileEditor({ initialState, siteHost, accent }: ProfileEditorProps) {
  const router = useRouter();
  const online = useOnline();
  const register = useUnsavedChanges((s) => s.register);
  const unregister = useUnsavedChanges((s) => s.unregister);

  const [state, setState] = useState<AdminProfileState>(initialState);
  const [draft, setDraft] = useState<ProfileEditable>(initialState.editing);
  const [baseline, setBaseline] = useState<ProfileEditable>(initialState.editing);
  const [version, setVersion] = useState(initialState.version);

  const [saving, setSaving] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<"avatar" | "resume" | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerView, setPickerView] = useState<"picker" | "customize">("picker");

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [confirmDiscardDraft, setConfirmDiscardDraft] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const resumeInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const dirtyCount = useMemo(() => countDirtyFields(draft, baseline), [draft, baseline]);
  const isDirty = dirtyCount > 0;

  useEffect(() => {
    register("profile", { dirtyCount });
  }, [dirtyCount, register]);

  useEffect(() => {
    return () => unregister("profile");
  }, [unregister]);

  const avatarUrl = useMemo(() => {
    if (!draft.avatarKey || !state.storagePublicBaseUrl) return null;
    return `${state.storagePublicBaseUrl.replace(/\/+$/, "")}/${draft.avatarKey.replace(/^\/+/, "")}`;
  }, [draft.avatarKey, state.storagePublicBaseUrl]);

  const resumeUrl = useMemo(() => {
    if (!draft.resumeKey || !state.storagePublicBaseUrl) return null;
    return `${state.storagePublicBaseUrl.replace(/\/+$/, "")}/${draft.resumeKey.replace(/^\/+/, "")}`;
  }, [draft.resumeKey, state.storagePublicBaseUrl]);

  const coverMeta = COVER_BG_BY_SLUG.get(draft.coverBgKey);

  const validateAll = useCallback((candidate: ProfileEditable) => {
    const parsed = profileEditableSchema.safeParse(candidate);
    if (parsed.success) return { ok: true as const, data: parsed.data, fieldErrors: {} };
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".");
      if (path && !fieldErrors[path]) fieldErrors[path] = issue.message;
    }
    return { ok: false as const, fieldErrors };
  }, []);

  const validateField = useCallback((path: string, candidate: ProfileEditable) => {
    const parsed = profileEditableSchema.safeParse(candidate);
    setErrors((prev) => {
      const next = { ...prev };
      if (parsed.success) {
        delete next[path];
        return next;
      }
      const match = parsed.error.issues.find((i) => i.path.join(".") === path);
      if (match) next[path] = match.message;
      else delete next[path];
      return next;
    });
  }, []);

  const updateDraft = useCallback((updater: (prev: ProfileEditable) => ProfileEditable) => {
    setDraft((prev) => updater(prev));
  }, []);

  const focusFirstError = useCallback(() => {
    requestAnimationFrame(() => {
      const invalid = formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']");
      if (invalid) {
        invalid.focus();
        invalid.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }, []);

  const persist = async (mode: "draft" | "publish") => {
    if (!online) return;
    setSubmitAttempted(true);
    const check = validateAll(draft);
    if (!check.ok) {
      setErrors(check.fieldErrors);
      focusFirstError();
      return;
    }

    setSaving(true);
    const endpoint = mode === "draft" ? "/api/admin/profile/draft" : "/api/admin/profile/publish";
    const res = await adminFetch<AdminProfileState>(endpoint, {
      method: mode === "draft" ? "PUT" : "POST",
      json: { version, profile: check.data },
    });
    setSaving(false);

    if (res.ok) {
      setState(res.data);
      setDraft(res.data.editing);
      setBaseline(res.data.editing);
      setVersion(res.data.version);
      setErrors({});
      setSubmitAttempted(false);
      toast({
        type: "success",
        title: mode === "draft" ? "Draft saved" : "Profile & hero published",
        description:
          mode === "publish"
            ? "Visitors now see your updated hero on the live site."
            : "Saved without changing the live site.",
        ...(mode === "publish"
          ? { action: { label: "View", onClick: () => window.open("/", "_blank", "noopener") } }
          : {}),
      });
      if (mode === "publish") {
        router.refresh();
      }
      return;
    }

    if (res.kind === "validation") {
      setErrors(res.fieldErrors);
      focusFirstError();
      return;
    }

    showApiErrorToast(res);
  };

  /** SaveBar / action bar Discard: resets the unsaved edits (the bars disable it when there are none). */
  const handleDiscard = () => {
    setDraft(baseline);
    setErrors({});
    setSubmitAttempted(false);
  };

  /** Shows the server's profile in the form (after a discard, or the Reload of a 409). */
  const applyServerState = (next: AdminProfileState) => {
    setState(next);
    setDraft(next.editing);
    setBaseline(next.editing);
    setVersion(next.version);
    setErrors({});
    setSubmitAttempted(false);
  };

  const reloadProfile = async () => {
    const res = await adminFetch<AdminProfileState>("/api/admin/profile");
    if (res.ok) applyServerState(res.data);
    else showApiErrorToast(res);
  };

  /**
   * Header "Discard draft" (PRO-028, OD-125): throws the saved draft away with the version check; the published
   * profile is untouched and shown again. Offered only when a published profile has a saved draft.
   */
  const handleDiscardDraft = async () => {
    setConfirmDiscardDraft(false);
    if (!online) return;
    setSaving(true);
    const res = await adminFetch<AdminProfileState>("/api/admin/profile/discard", {
      method: "POST",
      json: { version },
    });
    setSaving(false);
    if (res.ok) {
      applyServerState(res.data);
      toast({
        type: "success",
        title: "Draft discarded",
        description: "The editor shows the published version again.",
      });
      return;
    }
    showApiErrorToast(res, { subject: "Your profile", onReload: () => void reloadProfile() });
  };

  const handleUpload = async (kind: "avatar" | "resume", event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !online) return;

    setUploadingKind(kind);
    setStorageWarning(false);

    const presign = await adminFetch<{
      key: string;
      url: string;
      headers: Record<string, string>;
    }>("/api/admin/storage/presign", {
      method: "POST",
      json: { contentType: file.type, size: file.size },
    });

    if (!presign.ok) {
      setUploadingKind(null);
      if (presign.kind === "error" && presign.code === "storage_not_configured") {
        setStorageWarning(true);
        toast({
          type: "error",
          title: "Storage not configured",
          description: "Configure your R2 bucket in Settings → Storage before uploading.",
          action: { label: "Open", onClick: () => router.push("/admin/settings#storage") },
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
        setUploadingKind(null);
        toast({
          type: "error",
          title: "Upload failed",
          description: "Could not upload to R2. Verify your bucket CORS policy in Settings.",
        });
        return;
      }
    } catch {
      setUploadingKind(null);
      toast({
        type: "error",
        title: "Upload failed",
        description: "Check your connection and R2 bucket CORS rule.",
      });
      return;
    }

    const processed = await adminFetch<
      | {
          kind: "avatar";
          key: string;
          variants: Array<{ width: number; key: string }>;
        }
      | {
          kind: "resume";
          key: string;
          fileName: string;
          sizeBytes: number;
          uploadedAt: string;
        }
    >("/api/admin/profile/media/process", {
      method: "POST",
      json: { key: presign.data.key, kind, fileName: file.name },
    });

    setUploadingKind(null);

    if (!processed.ok) {
      if (processed.kind === "error" && processed.code === "storage_not_configured") {
        setStorageWarning(true);
      }
      showApiErrorToast(processed);
      return;
    }

    if (processed.data.kind === "avatar") {
      const data = processed.data;
      updateDraft((prev) => ({
        ...prev,
        avatarKey: data.key,
        avatarVariants: data.variants,
      }));
      toast({
        type: "success",
        title: "Profile photo ready",
        description: "Save draft or publish to apply.",
      });
    } else {
      const data = processed.data;
      updateDraft((prev) => ({
        ...prev,
        resumeKey: data.key,
        resumeFileName: data.fileName,
        resumeSizeBytes: data.sizeBytes,
        resumeUploadedAt: data.uploadedAt,
      }));
      toast({
        type: "success",
        title: "Resume uploaded",
        description: "Save draft or publish to apply.",
      });
    }
  };

  const socialLinkErrors = useMemo(() => {
    const out: Record<number, string> = {};
    for (const [key, msg] of Object.entries(errors)) {
      const match = /^socialLinks\.(\d+)\.url$/.exec(key);
      if (match) out[Number(match[1])] = msg;
    }
    return out;
  }, [errors]);

  const errorCount = Object.keys(errors).length;
  const barState: AdminSaveBarState = saving ? "saving" : isDirty ? "dirty" : "saved";
  const savedDetail = state.hasDraft
    ? `Draft${state.draftUpdatedAt ? ` · ${formatShortDate(String(state.draftUpdatedAt))}` : ""}`
    : state.publishedAt
      ? `Published · ${formatShortDate(String(state.publishedAt))}`
      : undefined;

  const canDiscardDraft = state.hasDraft && state.publishedAt !== null;

  return (
    <div className="relative flex flex-col gap-space-6 pb-24" data-slot="profile-editor">
      {/* Page header (96:2642) */}
      <div className="flex flex-wrap items-end justify-between gap-space-4">
        <div className="flex min-w-px flex-1 flex-col gap-space-1">
          <h1 className="text-heading-admin-page text-foreground">Profile &amp; hero</h1>
          <p className="text-body-small text-foreground-secondary">
            The first thing visitors see. Your name, photo and bio are also used for search and
            social previews.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-space-2">
          {canDiscardDraft ? (
            // Not drawn in Figma (OD-125): a saved draft of the published profile can be thrown away.
            <Button
              variant="ghost"
              disabled={!online || saving}
              onClick={() => setConfirmDiscardDraft(true)}
            >
              Discard draft
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <a href="/" target="_blank" rel="noopener noreferrer">
              <span>View on site</span>
              <Icon name="arrow-up-right-01" size={16} />
            </a>
          </Button>
        </div>
      </div>
      <DiscardDraftDialog
        open={confirmDiscardDraft}
        onOpenChange={setConfirmDiscardDraft}
        withUnsavedEdits={isDirty}
        onConfirm={() => void handleDiscardDraft()}
      />

      {/* Validation summary (ADM-063) & storage alert */}
      {submitAttempted && errorCount > 0 ? (
        <div
          role="alert"
          className="flex items-center gap-space-2-5 rounded-lg border border-destructive-border bg-destructive-subtle px-space-4 py-space-3 text-body-small text-destructive-strong"
        >
          <Icon name="alert-circle" size={18} />
          <span>
            {errorCount} {errorCount === 1 ? "field needs" : "fields need"} attention before you can
            save.
          </span>
        </div>
      ) : null}

      {storageWarning || !state.storageConfigured ? (
        <div className="flex flex-wrap items-center justify-between gap-space-3 rounded-lg border border-warning-border bg-warning-subtle px-space-4 py-space-3 text-body-small text-warning-foreground">
          <div className="flex items-center gap-space-2">
            <Icon name="alert-circle" size={18} />
            <span>
              Storage isn&apos;t configured yet. Configure Cloudflare R2 to upload a photo or resume
              PDF.
            </span>
          </div>
          <Link
            href="/admin/settings#storage"
            className="text-label-strong underline underline-offset-4"
          >
            Configure Storage
          </Link>
        </div>
      ) : null}

      {/* Two-column workspace (96:2647) */}
      <div className="grid items-start gap-space-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div ref={formRef} className="flex flex-col gap-space-5">
          {/* Card / Identity (96:2649) */}
          <section
            className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
            data-slot="profile-card"
          >
            <div
              data-slot="profile-card-header"
              className="border-b border-border px-space-6 py-space-4"
            >
              <h2 className="text-heading-h4 leading-[19px] text-foreground">Identity</h2>
            </div>

            {/* Body 96:2652: padding 20/24/24, gap 20. */}
            <div
              data-slot="profile-card-body"
              className="flex flex-col gap-space-5 px-space-6 pt-space-5 pb-space-6"
            >
              {/* Profile photo row (96:2653) */}
              <div
                data-slot="profile-photo-row"
                className="flex flex-wrap items-center gap-space-4"
              >
                <div className="flex size-[72px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-muted text-heading-h4 text-foreground">
                  {avatarUrl ? (
                    <Image
                      loader={r2ImageLoader}
                      src={avatarUrl}
                      width={72}
                      height={72}
                      alt={draft.fullName || "Profile photo"}
                      sizes="72px"
                      className="size-full object-cover"
                    />
                  ) : (
                    <span>{initialsOf(draft.fullName) || "?"}</span>
                  )}
                </div>

                <div className="flex min-w-[200px] flex-1 flex-col gap-0.5">
                  <span className="text-label-small leading-[18px] text-foreground">
                    Profile photo
                  </span>
                  <span className="text-caption leading-4 text-muted-foreground">
                    Square JPG or PNG, at least 400 × 400. Shown in the hero and the admin.
                  </span>
                </div>

                <div className="flex items-center gap-space-2">
                  {draft.avatarKey ? (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() =>
                        updateDraft((prev) => ({
                          ...prev,
                          avatarKey: null,
                          avatarVariants: [],
                        }))
                      }
                    >
                      Remove
                    </Button>
                  ) : null}
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    className="sr-only"
                    aria-label="Upload profile photo"
                    onChange={(event) => handleUpload("avatar", event)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!online || uploadingKind !== null}
                    onClick={() => avatarInputRef.current?.click()}
                  >
                    <Icon name="upload-04" size={16} />
                    <span>{uploadingKind === "avatar" ? "Uploading…" : "Replace"}</span>
                  </Button>
                </div>
              </div>

              {/* Cover background selector (96:2678) */}
              <div className="flex flex-col gap-space-2">
                <div className="flex flex-wrap items-center justify-between gap-space-2">
                  <span className="text-label-small text-foreground">Cover background</span>
                  <span className="text-caption text-muted-foreground">
                    React Bits · 64 animated options
                  </span>
                </div>

                {/* Selector (134:1383): static Figma preview art, radius-lg, "Active on site" tag at 10/10. */}
                <div className="overflow-hidden rounded-lg border border-border bg-card">
                  <div
                    data-slot="profile-cover-preview"
                    className="relative h-[112px] w-full bg-[#09090b]"
                  >
                    <CoverThumbnail slug={draft.coverBgKey} />
                    <span className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-background py-1 pr-2.5 pl-2 text-caption text-foreground">
                      <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
                      <span>Active on site</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-space-3 border-t border-border px-space-3-5 py-space-3">
                    <div className="flex min-w-[160px] flex-1 flex-col gap-0.5">
                      <span className="text-label-strong text-foreground">
                        {coverMeta?.name ?? draft.coverBgKey}
                      </span>
                      <span className="text-caption text-muted-foreground">
                        {coverMeta?.categoryTag ?? "Animated"} ·{" "}
                        {draft.coverBgConfig.useBrandColors ? "brand colors" : "original palette"} ·
                        speed {draft.coverBgConfig.speed}%
                      </span>
                    </div>

                    <div className="flex items-center gap-space-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setPickerView("customize");
                          setPickerOpen(true);
                        }}
                      >
                        <Icon name="settings-01" size={16} />
                        <span>Customize</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setPickerView("picker");
                          setPickerOpen(true);
                        }}
                      >
                        <Icon name="image-01" size={16} />
                        <span>Change background</span>
                      </Button>
                    </div>
                  </div>
                </div>

                <p className="text-caption text-muted-foreground">
                  Animations pause for visitors who prefer reduced motion. No image upload needed.
                </p>
              </div>

              {/* Full name & Location row (96:2732) */}
              <div className="grid gap-space-4 sm:grid-cols-2">
                <Input
                  label="Full name"
                  value={draft.fullName}
                  error={errors.fullName}
                  maxLength={80}
                  onChange={(event) =>
                    updateDraft((prev) => ({ ...prev, fullName: event.target.value }))
                  }
                  onBlur={() => validateField("fullName", draft)}
                />
                <Input
                  label="Location"
                  leadingIcon="location-01"
                  value={draft.location}
                  error={errors.location}
                  maxLength={80}
                  onChange={(event) =>
                    updateDraft((prev) => ({ ...prev, location: event.target.value }))
                  }
                  onBlur={() => validateField("location", draft)}
                />
              </div>

              {/* Headline (96:2733) */}
              <Input
                label="Headline"
                value={draft.headline}
                error={errors.headline}
                counter={`${draft.headline.length} / 48`}
                helper="One line under your name. Keep the company in the status badge."
                onChange={(event) =>
                  updateDraft((prev) => ({ ...prev, headline: event.target.value }))
                }
                onBlur={() => validateField("headline", draft)}
              />

              {/* Optional Hero tagline (OD-82) */}
              <Input
                label="Hero intro line"
                value={draft.tagline}
                error={errors.tagline}
                counter={`${draft.tagline.length} / 160`}
                helper="Shown below your role on the public hero. Optional."
                onChange={(event) =>
                  updateDraft((prev) => ({ ...prev, tagline: event.target.value }))
                }
                onBlur={() => validateField("tagline", draft)}
              />

              {/* Status badge card (96:2747) */}
              {/* Status badge 96:2747: 1px `border`, radius lg, padding 14/16, gap 16; stack gap 6; options 170 wide, gap 10. */}
              <div
                data-slot="profile-status-box"
                className="flex flex-wrap items-center gap-space-4 rounded-lg border border-border px-space-4 py-space-3-5"
              >
                <div className="flex min-w-[220px] flex-1 flex-col items-start gap-space-1-5">
                  <span className="text-label-small leading-[18px] text-foreground">
                    Status badge
                  </span>
                  <ProfileStatusPill
                    showStatusBadge={draft.showStatusBadge}
                    openToWork={draft.openToWork}
                    currentCompany={state.currentCompany}
                    variant="admin"
                    fallbackText={
                      draft.showStatusBadge
                        ? state.currentCompany
                          ? undefined
                          : "Currently at current role"
                        : null
                    }
                  />
                  {!draft.showStatusBadge ? (
                    <span className="text-caption leading-4 text-muted-foreground">
                      Badge hidden on hero
                    </span>
                  ) : null}
                  <span className="text-caption leading-4 text-muted-foreground">
                    Pulled from your current role in Experience. Turn on &ldquo;Open to work&rdquo;
                    to change it.
                  </span>
                </div>

                <div
                  data-slot="profile-status-options"
                  className="flex w-[170px] flex-col items-end gap-space-2-5"
                >
                  <Switch
                    checked={draft.showStatusBadge}
                    onCheckedChange={(checked) =>
                      updateDraft((prev) => ({ ...prev, showStatusBadge: checked }))
                    }
                    label="Show badge"
                    expandedTouchTarget
                    labelStart
                  />
                  <Switch
                    checked={draft.openToWork}
                    onCheckedChange={(checked) =>
                      updateDraft((prev) => ({ ...prev, openToWork: checked }))
                    }
                    label="Open to work"
                    expandedTouchTarget
                    labelStart
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Card / Bio (96:2763) */}
          <section
            className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
            data-slot="profile-card"
          >
            <div
              data-slot="profile-card-header"
              className="flex flex-col gap-0.5 border-b border-border px-space-6 py-space-4"
            >
              <h2 className="text-heading-h4 leading-[19px] text-foreground">Bio</h2>
              <p className="text-caption leading-4 text-muted-foreground">
                Two or three sentences about what you do. Plain text.
              </p>
            </div>
            <div
              data-slot="profile-card-body"
              className="flex flex-col gap-space-5 px-space-6 pt-space-5 pb-space-6"
            >
              <Textarea
                label="Short bio"
                value={draft.bio}
                error={errors.bio}
                counter={`${draft.bio.length} / 280`}
                helper='Visitors see the whole thing — no "read more".'
                onChange={(event) => updateDraft((prev) => ({ ...prev, bio: event.target.value }))}
                onBlur={() => validateField("bio", draft)}
              />
            </div>
          </section>

          {/* Card / Buttons & links (96:2775) */}
          <section
            className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
            data-slot="profile-card"
          >
            <div
              data-slot="profile-card-header"
              className="flex flex-col gap-0.5 border-b border-border px-space-6 py-space-4"
            >
              <h2 className="text-heading-h4 leading-[19px] text-foreground">
                Buttons &amp; links
              </h2>
              <p className="text-caption leading-4 text-muted-foreground">
                The two hero buttons and your social icons.
              </p>
            </div>

            <div
              data-slot="profile-card-body"
              className="flex flex-col gap-space-5 px-space-6 pt-space-5 pb-space-6"
            >
              <div className="grid gap-space-4 sm:grid-cols-2">
                <Input
                  label="Primary button"
                  value={draft.primaryCtaLabel}
                  error={errors.primaryCtaLabel}
                  maxLength={32}
                  helper="Scrolls to Let's Talk"
                  onChange={(event) =>
                    updateDraft((prev) => ({ ...prev, primaryCtaLabel: event.target.value }))
                  }
                  onBlur={() => validateField("primaryCtaLabel", draft)}
                />
                <Input
                  label="Secondary button"
                  value={draft.secondaryCtaLabel}
                  error={errors.secondaryCtaLabel}
                  maxLength={32}
                  helper="Opens your resume PDF"
                  onChange={(event) =>
                    updateDraft((prev) => ({ ...prev, secondaryCtaLabel: event.target.value }))
                  }
                  onBlur={() => validateField("secondaryCtaLabel", draft)}
                />
              </div>

              {/* Resume file row (96:2807) */}
              {/* Resume file 96:2807: 1px `border`, radius lg, padding 12/14, gap 14; 36px tile (padding 8, radius md, `destructive-muted`). */}
              <div
                data-slot="profile-resume-row"
                className="flex flex-wrap items-center gap-space-3-5 rounded-lg border border-border px-space-3-5 py-space-3"
              >
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-destructive-muted text-destructive">
                  <Icon name="file-01" size={18} />
                </span>

                <div className="flex min-w-[180px] flex-1 flex-col gap-0.5">
                  <span className="truncate text-label-small leading-[18px] text-foreground">
                    {draft.resumeFileName ?? "No resume PDF uploaded yet"}
                  </span>
                  <span className="text-caption text-muted-foreground">
                    {draft.resumeKey
                      ? `PDF · ${formatBytes(draft.resumeSizeBytes)}${
                          draft.resumeUploadedAt
                            ? ` · uploaded ${formatShortDate(draft.resumeUploadedAt)}`
                            : ""
                        }`
                      : "PDF up to 10 MB"}
                  </span>
                </div>

                <div className="flex items-center gap-space-2">
                  {resumeUrl ? (
                    <Button asChild variant="outline">
                      <a href={resumeUrl} target="_blank" rel="noopener noreferrer">
                        <Icon name="view" size={16} />
                        <span>Preview</span>
                      </a>
                    </Button>
                  ) : (
                    <Button type="button" variant="outline" disabled>
                      <Icon name="view" size={16} />
                      <span>Preview</span>
                    </Button>
                  )}

                  <input
                    ref={resumeInputRef}
                    type="file"
                    accept="application/pdf"
                    className="sr-only"
                    aria-label="Upload resume PDF"
                    onChange={(event) => handleUpload("resume", event)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!online || uploadingKind !== null}
                    onClick={() => resumeInputRef.current?.click()}
                  >
                    <Icon name="upload-04" size={16} />
                    <span>
                      {uploadingKind === "resume"
                        ? "Uploading…"
                        : draft.resumeKey
                          ? "Replace"
                          : "Upload"}
                    </span>
                  </Button>
                </div>
              </div>

              <SocialLinksEditor
                links={draft.socialLinks}
                errors={socialLinkErrors}
                onChange={(socialLinks) => updateDraft((prev) => ({ ...prev, socialLinks }))}
              />
            </div>
          </section>
        </div>

        {/* Sticky Live Preview column (96:2911) */}
        <div className="xl:sticky xl:top-20">
          <ProfilePreviews
            draft={draft}
            avatarSrc={avatarUrl}
            siteHost={siteHost}
            accent={accent}
            currentCompany={state.currentCompany}
          />
        </div>
      </div>

      {/* Desktop floating SaveBar (96:2955) */}
      <AdminFloatingBar>
        <AdminSaveBar
          state={barState}
          dirtyCount={dirtyCount}
          savedDetail={savedDetail}
          onDiscard={isDirty ? handleDiscard : undefined}
          onSaveDraft={() => persist("draft")}
          onPublish={() => persist("publish")}
        />
      </AdminFloatingBar>

      {/* Mobile docked Action Bar (107:4960) */}
      <div className="fixed inset-x-0 bottom-[60px] z-30 lg:hidden">
        <MobileActionBar
          state={barState}
          dirtyCount={dirtyCount}
          savedDetail={savedDetail}
          onDiscard={isDirty ? handleDiscard : undefined}
          onSaveDraft={() => persist("draft")}
          onPublish={() => persist("publish")}
        />
      </div>

      {/* Cover Background Picker Modal */}
      <CoverPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        activeSlug={draft.coverBgKey}
        activeConfig={draft.coverBgConfig}
        initialView={pickerView}
        accent={accent}
        onApply={(slug, config) =>
          updateDraft((prev) => ({
            ...prev,
            coverBgKey: slug,
            coverBgConfig: config,
          }))
        }
      />
    </div>
  );
}
