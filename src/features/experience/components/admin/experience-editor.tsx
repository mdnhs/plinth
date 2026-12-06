// client: /admin/experience/new and /[id] editor (2062:8518) with live preview, uploads, SaveBar and leave guard
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import {
  AdminFloatingBar,
  adminFetch,
  showApiErrorToast,
  useMobileAppBar,
  useOnline,
  useUnsavedChanges,
  validationSummary,
  type AdminFetchResult,
} from "@/features/admin-shell/client";
import { GalleryCard, mediaUrl, useGalleryEditor } from "@/features/content-editor/client";
import type { ExperienceSnapshotRow } from "@/server/db/schema";
import { AdminSaveBar, type AdminSaveBarState } from "@/shared/ui/admin/save-bar";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { StatusBadge } from "@/shared/ui/status-badge";
import { toast } from "@/shared/ui/toast";
import { countDirtyFields, keepLocalEdits, relativeTime, statusMeta } from "../../lib/admin";
import { UPLOAD_MAX_BYTES, uploadExperienceImage, type UploadResult } from "../../lib/upload";
import {
  EXPERIENCE_LIMITS,
  emptyExperienceEditable,
  experienceCreateSchema,
  experienceEditableSchema,
  experiencePublishableSchema,
  type AdminExperience,
} from "../../schemas/experience";
import { BasicsCard } from "./basics-card";
import { ContentCard } from "./content-card";
import { logoVariantKey } from "./logo-tile";
import { MobileExperienceEditor } from "./mobile-experience-editor";
import { PreviewColumn } from "./preview-column";
import { DeleteRoleDialog, RowMenu, runRoleAction } from "./row-menu";
import { SharingCard } from "./sharing-card";
import { DangerZoneCard, VisibilityCard } from "./visibility-card";

export type ExperienceEditorProps = {
  /** The role being edited, or null on `/admin/experience/new`. */
  role: AdminExperience | null;
  /** Storage state for a new role (an existing role carries its own). */
  storage?: { configured: boolean; publicBaseUrl: string | null };
  siteHost: string;
  /** For the meta title placeholder (EXP-039). */
  ownerName: string;
  /** Skills of the other roles, for suggestions (OD-97). */
  skillPool: string[];
  /** Server time (ISO) for relative dates. */
  now?: string;
};

type Issue = { path: PropertyKey[]; message: string };

function issuesToErrors(issues: readonly Issue[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".");
    const key = path.startsWith("skills.") ? "skills" : path;
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}

/** The body of a create: the slug is generated from the company when left empty (EXP-003, EXP-007). */
function createBody(value: ExperienceSnapshotRow) {
  const { slug, ...rest } = value;
  return slug.trim() ? { ...rest, slug } : rest;
}

/**
 * The Experience editor (EXP-034..EXP-043, Figma `2062:8518`): header, Basics, Content, Gallery, Search & sharing,
 * Visibility and Danger zone cards, the sticky Live preview and Ready to publish column, the floating SaveBar and the
 * unsaved-changes guard ("on this role").
 */
export function ExperienceEditor({
  role,
  storage,
  siteHost,
  ownerName,
  skillPool,
  now,
}: ExperienceEditorProps) {
  const router = useRouter();
  const online = useOnline();
  const register = useUnsavedChanges((s) => s.register);
  const unregister = useUnsavedChanges((s) => s.unregister);
  const discardVersion = useUnsavedChanges((s) => s.discardVersion);
  const clock = useMemo(() => (now ? new Date(now) : new Date()), [now]);

  const [current, setCurrent] = useState<AdminExperience | null>(role);
  const initialValue = useMemo(() => role?.editing ?? emptyExperienceEditable(), [role]);
  const [value, setValue] = useState<ExperienceSnapshotRow>(initialValue);
  const [baseline, setBaseline] = useState<ExperienceSnapshotRow>(initialValue);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<{ mode: "draft" | "publish"; messages: string[] } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [storageMissing, setStorageMissing] = useState(false);
  const [logo, setLogo] = useState<{
    uploading: boolean;
    error: string | null;
    fileName: string | null;
  }>({
    uploading: false,
    error: null,
    fileName: null,
  });
  const [ogUploading, setOgUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  const isNew = current === null;
  const publicBaseUrl = current?.storagePublicBaseUrl ?? storage?.publicBaseUrl ?? null;
  const storageConfigured =
    (current?.storageConfigured ?? storage?.configured ?? false) && !storageMissing;
  const uploadsDisabled = !storageConfigured || !online;

  const dirtyCount = useMemo(() => countDirtyFields(value, baseline), [value, baseline]);
  const isDirty = dirtyCount > 0;

  // Newer server data for this role (router.refresh, or Next showing this kept-alive page again) replaces a clean
  // form; unsaved edits are never replaced (a save then answers 409 and Reload merges, EXP-043).
  const [seenRole, setSeenRole] = useState(role);
  if (seenRole !== role) {
    setSeenRole(role);
    if (role && (!current || role.version > current.version) && !isDirty) {
      setCurrent(role);
      setValue(role.editing);
      setBaseline(role.editing);
    }
  }

  useEffect(() => {
    register("experience", { dirtyCount, noun: "role" });
  }, [dirtyCount, register]);
  useEffect(() => () => unregister("experience"), [unregister]);
  // "Discard changes" in the leave dialog resets the local edits.
  const seenDiscard = useRef(discardVersion);
  useEffect(() => {
    if (discardVersion !== seenDiscard.current) {
      seenDiscard.current = discardVersion;
      setValue(baseline);
      setErrors({});
    }
  }, [discardVersion, baseline]);

  const update = useCallback((patch: Partial<ExperienceSnapshotRow>) => {
    setValue((prev) => ({ ...prev, ...patch }));
  }, []);

  const validate = useCallback(
    (path: string) => {
      const parsed = (isNew ? experienceCreateSchema : experienceEditableSchema).safeParse(
        isNew ? createBody(value) : value,
      );
      setErrors((prev) => {
        const next = { ...prev };
        delete next[path];
        if (!parsed.success) {
          const found = issuesToErrors(parsed.error.issues)[path];
          if (found) next[path] = found;
        }
        return next;
      });
    },
    [isNew, value],
  );

  const focusFirstError = useCallback(() => {
    requestAnimationFrame(() => {
      // The mobile and desktop layouts both render some fields (CSS shows one): focus the visible one.
      const invalid = [
        ...(formRef.current?.querySelectorAll<HTMLElement>("[aria-invalid='true']") ?? []),
      ].find((el) => (typeof el.checkVisibility === "function" ? el.checkVisibility() : true));
      invalid?.focus();
      invalid?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    });
  }, []);

  /**
   * Takes the server's answer: `current` (version) and the baseline come from it; the form keeps what the owner
   * changed since `sent` was sent (EXP-042: typing or an upload finishing during the save is not wiped).
   */
  const applySaved = (saved: AdminExperience, sent: ExperienceSnapshotRow) => {
    setCurrent(saved);
    setBaseline(saved.editing);
    setValue((prev) => keepLocalEdits(prev, sent, saved.editing));
    setErrors({});
    setSummary(null);
  };

  // The baseline the last render showed, for Reload (a toast action runs after later renders).
  const baselineRef = useRef(baseline);
  useEffect(() => {
    baselineRef.current = baseline;
  }, [baseline]);

  /** 409 Reload (EXP-043): the latest role from the server; the owner's unsaved edits stay on top of it. */
  const reloadRole = async (id: string) => {
    const res = await adminFetch<AdminExperience>(`/api/admin/experience/${id}`);
    if (!res.ok) {
      showApiErrorToast(res, { subject: "This role" });
      return;
    }
    const before = baselineRef.current;
    setCurrent(res.data);
    setBaseline(res.data.editing);
    setValue((prev) => keepLocalEdits(prev, before, res.data.editing));
  };

  const conflictHandlers = (id: string | undefined) => ({
    subject: "This role",
    onReload: id ? () => void reloadRole(id) : () => router.refresh(),
  });

  const handleFailure = (
    res: Extract<AdminFetchResult<unknown>, { ok: false }>,
    mode: "draft" | "publish",
    id: string | undefined,
  ) => {
    if (res.kind === "validation") {
      setErrors(res.fieldErrors);
      setSummary({ mode, messages: Object.values(res.fieldErrors) });
      focusFirstError();
      return;
    }
    if (res.kind === "error" && res.code === "slug_taken") {
      setErrors((prev) => ({ ...prev, slug: "Another role already uses this URL" }));
      focusFirstError();
      return;
    }
    showApiErrorToast(res, conflictHandlers(id));
  };

  const savedToast = (mode: "draft" | "publish") =>
    toast(
      mode === "draft"
        ? {
            type: "success",
            title: "Draft saved",
            description: "Saved without changing the live site.",
          }
        : {
            type: "success",
            title: "Role published",
            description: "Visitors now see it on the site.",
          },
    );

  const persist = async (mode: "draft" | "publish") => {
    if (!online || saving) return;
    const sent = value;
    const schema =
      mode === "publish"
        ? experiencePublishableSchema
        : isNew
          ? experienceCreateSchema
          : experienceEditableSchema;
    const candidate = isNew && mode === "draft" ? createBody(sent) : sent;
    const parsed =
      isNew && mode === "publish"
        ? experiencePublishableSchema.safeParse({ ...sent, slug: sent.slug || "pending" })
        : schema.safeParse(candidate);
    if (!parsed.success) {
      const fieldErrors = issuesToErrors(parsed.error.issues);
      setErrors(fieldErrors);
      setSummary({ mode, messages: Object.values(fieldErrors) });
      focusFirstError();
      return;
    }

    setSaving(true);
    let target = current;
    let payload = sent;
    if (!target) {
      const created = await adminFetch<AdminExperience>("/api/admin/experience", {
        method: "POST",
        json: createBody(sent),
      });
      if (!created.ok) {
        setSaving(false);
        handleFailure(created, mode, undefined);
        return;
      }
      target = created.data;
      // The role exists from here on, even if the publish below fails: later saves go to it, never to a second
      // create, and the URL is its edit page. history.replaceState keeps this editor mounted (router.replace would
      // remount it and drop anything typed meanwhile).
      applySaved(created.data, sent);
      window.history.replaceState(null, "", `/admin/experience/${created.data.id}`);
      if (mode === "draft") {
        setSaving(false);
        savedToast("draft");
        return;
      }
      payload = { ...sent, slug: created.data.editing.slug };
    }
    const res = await adminFetch<AdminExperience>(
      `/api/admin/experience/${target.id}/${mode === "draft" ? "draft" : "publish"}`,
      {
        method: mode === "draft" ? "PUT" : "POST",
        json: { version: target.version, experience: payload },
      },
    );
    setSaving(false);
    if (!res.ok) {
      handleFailure(res, mode, target.id);
      return;
    }
    applySaved(res.data, payload);
    savedToast(mode);
    if (mode === "publish") router.refresh();
  };

  // A saved draft cannot be discarded here: the SaveBar and the mobile action bar disable Discard in the Saved
  // state (Figma 87:806, 107:4935), so Discard only resets unsaved edits.
  const discard = () => {
    setValue(baseline);
    setErrors({});
    setSummary(null);
  };

  const upload = useCallback(
    (
      file: File,
      kind: "photo" | "logo" | "og",
      onProgress: (r: number) => void = () => {},
    ): Promise<UploadResult> => uploadExperienceImage(file, kind, onProgress),
    [],
  );

  const galleryEditor = useGalleryEditor({
    gallery: value.gallery,
    onChange: (change) => setValue((prev) => ({ ...prev, gallery: change(prev.gallery) })),
    disabled: uploadsDisabled,
    max: EXPERIENCE_LIMITS.gallery,
    maxBytes: UPLOAD_MAX_BYTES.photo,
    upload: (file, onProgress) => upload(file, "photo", onProgress),
    onStorageMissing: () => setStorageMissing(true),
  });

  const pickLogo = async (file: File) => {
    if (uploadsDisabled) return;
    setLogo({ uploading: true, error: null, fileName: null });
    const result = await upload(file, "logo");
    if (result.ok) {
      setLogo({ uploading: false, error: null, fileName: file.name });
      update({ logoKey: result.image.key, logoVariants: result.image.variants });
      return;
    }
    if (result.kind === "storage_not_configured") setStorageMissing(true);
    setLogo({ uploading: false, error: result.message, fileName: null });
  };

  const pickOg = async (file: File) => {
    if (uploadsDisabled) return;
    setOgUploading(true);
    const result = await upload(file, "og");
    setOgUploading(false);
    if (result.ok) {
      update({ ogImageKey: result.image.key });
      return;
    }
    if (result.kind === "storage_not_configured") setStorageMissing(true);
    toast({ type: "error", title: "Couldn't upload the image", description: result.message });
  };

  const uploadDetailsImage = useCallback(
    async (file: File) => {
      const result = await upload(file, "photo");
      if (!result.ok) throw new Error(result.message);
      return { key: result.image.key, width: result.image.width, height: result.image.height };
    },
    [upload],
  );

  const onBack = async (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isDirty) return;
    event.preventDefault();
    if (await useUnsavedChanges.getState().confirmLeave()) router.push("/admin/experience");
  };

  const deleteRole = async () => {
    setConfirmDelete(false);
    if (!current) return;
    if (await runRoleAction(menuRole(current), "delete")) {
      unregister("experience");
      router.push("/admin/experience");
    }
  };

  const title = isNew
    ? "New experience"
    : [baseline.role, baseline.company].filter(Boolean).join(" · ") || "Untitled role";
  const live = current?.status === "published" && current.published.showDetailsLink;
  const logoUrl = mediaUrl(publicBaseUrl, logoVariantKey(value.logoKey, value.logoVariants, 96));
  const ogImageUrl = mediaUrl(publicBaseUrl, value.ogImageKey);
  const barState: AdminSaveBarState = saving ? "saving" : isDirty ? "dirty" : "saved";
  const savedDetail = current?.hasDraft
    ? `Draft${current.draftUpdatedAt ? ` · ${relativeTime(current.draftUpdatedAt, clock)}` : ""}`
    : current?.publishedAt
      ? `Published · ${relativeTime(current.publishedAt, clock)}`
      : undefined;

  const errorCount = Object.keys(errors).length;
  const liveSlug = live && current ? current.published.slug : null;
  const discardAction = isDirty ? discard : undefined;

  // The mobile app bar's eye (EXP-052): the public page of a live role, disabled otherwise.
  // Keyed by this route's pathname, so the next route never shows it (EXP-052).
  const pathname = usePathname();
  const setTrailing = useMobileAppBar((s) => s.setTrailing);
  const clearTrailing = useMobileAppBar((s) => s.clearTrailing);
  useEffect(() => {
    setTrailing(
      pathname,
      liveSlug
        ? { href: `/experience/${liveSlug}`, external: true, disabled: false }
        : { disabled: true },
    );
  }, [liveSlug, pathname, setTrailing]);
  useEffect(() => () => clearTrailing(pathname), [clearTrailing, pathname]);

  return (
    <div
      ref={formRef}
      className="relative flex flex-col gap-space-4 pb-[150px] lg:gap-space-6 lg:pb-24"
      data-slot="experience-editor"
    >
      {/* Header group 105:4597: back link, then the page header (gap 12). */}
      <div data-slot="experience-edit-header" className="hidden flex-col gap-space-3 lg:flex">
        <Link
          href="/admin/experience"
          onClick={onBack}
          className="inline-flex w-fit items-center gap-space-1 rounded-xs text-label-small text-muted-foreground outline-none hover:text-foreground focus-visible:ring-focus"
        >
          <Icon name="arrow-left-01" size={16} />
          All experience
        </Link>
        <div className="flex items-center gap-space-4">
          <div className="flex min-w-px flex-1 flex-col gap-space-1-5">
            <h1 className="truncate text-heading-admin-page text-foreground">{title}</h1>
            <div className="flex items-center gap-space-2-5">
              <StatusBadge status={current?.status ?? "draft"} />
              <span className="text-caption leading-4 text-muted-foreground">
                {statusMeta(current?.status ?? "draft", current?.publishedAt ?? null, clock)}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-start gap-space-2">
            {live ? (
              <Button asChild variant="outline" className="w-[131px]">
                <a
                  href={`/experience/${current.published.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View on site
                  <Icon name="arrow-up-right-01" size={16} />
                </a>
              </Button>
            ) : (
              <Button
                variant="outline"
                disabled
                trailingIcon="arrow-up-right-01"
                className="w-[131px]"
              >
                View on site
              </Button>
            )}
            {current ? (
              <RowMenu
                role={menuRole(current)}
                withEdit={false}
                unsavedEdits={isDirty}
                onReload={() => void reloadRole(current.id)}
                onDone={(action, updated) => {
                  if (action === "delete") {
                    unregister("experience");
                    router.push("/admin/experience");
                  } else if (action === "discard" && updated) {
                    // The saved draft is gone: the form shows the published role (unsaved edits go too, as the
                    // confirm said). EXP-044, OD-125.
                    setCurrent(updated);
                    setBaseline(updated.editing);
                    setValue(updated.editing);
                    setErrors({});
                    setSummary(null);
                    router.refresh();
                  } else {
                    router.refresh();
                    void adminFetch<AdminExperience>(`/api/admin/experience/${current.id}`).then(
                      (res) => {
                        if (res.ok) setCurrent(res.data);
                      },
                    );
                  }
                }}
              />
            ) : null}
          </div>
        </div>
      </div>

      {summary && errorCount > 0 ? (
        <div
          role="alert"
          className="flex flex-col gap-space-1 rounded-lg border border-destructive-border bg-destructive-subtle px-space-4 py-space-3 text-body-small text-destructive-strong"
        >
          <span className="flex items-center gap-space-2-5">
            <Icon name="alert-circle" size={18} />
            {summary.mode === "publish"
              ? `Fix ${errorCount} ${errorCount === 1 ? "field" : "fields"} before publishing`
              : validationSummary(errors)}
          </span>
          <ul className="list-disc pl-space-8">
            {Object.values(errors).map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {!storageConfigured ? (
        <div className="flex flex-wrap items-center justify-between gap-space-3 rounded-lg border border-warning-border bg-warning-subtle px-space-4 py-space-3 text-body-small text-warning-foreground">
          <span className="flex items-center gap-space-2">
            <Icon name="alert-circle" size={18} />
            Storage isn&apos;t configured yet. Configure Cloudflare R2 to upload a logo or photos.
          </span>
          <Link
            href="/admin/settings#storage"
            className="text-label-strong underline underline-offset-4"
          >
            Configure Storage
          </Link>
        </div>
      ) : null}

      {/* Columns 100:5201: form 720 (cards 20 apart) and the 360 preview column, gap 24. */}
      <div className="grid items-start gap-space-6 xl:grid-cols-[minmax(0,720px)_360px]">
        <div
          data-slot="experience-form"
          className="flex min-w-0 flex-col gap-space-4 lg:gap-space-5"
        >
          {/* Mobile 109:4940 / 2062:13710 below lg (OD-54): the drawn parts, then the desktop cards (OD-93). */}
          <div className="lg:hidden">
            <MobileExperienceEditor
              title={isNew ? "New experience" : "Edit experience"}
              value={value}
              update={update}
              errors={errors}
              validate={validate}
              status={current?.status ?? "draft"}
              statusMeta={statusMeta(
                current?.status ?? "draft",
                current?.publishedAt ?? null,
                clock,
              )}
              gallery={{
                items: value.gallery,
                onChange: (gallery) => update({ gallery }),
                publicBaseUrl,
                disabled: uploadsDisabled,
                editor: galleryEditor,
              }}
              bar={{
                state: barState,
                dirtyCount,
                savedDetail,
                disabled: !online,
                onDiscard: discardAction,
                onSaveDraft: () => void persist("draft"),
                onPublish: () => void persist("publish"),
              }}
            />
          </div>
          <BasicsCard
            value={value}
            update={update}
            errors={errors}
            validate={validate}
            logo={{
              logoUrl,
              fileName: logo.fileName,
              hasLogo: Boolean(value.logoKey),
              uploading: logo.uploading,
              error: logo.error,
              disabled: uploadsDisabled,
              onPick: (file) => void pickLogo(file),
              onRemove: () => {
                setLogo({ uploading: false, error: null, fileName: null });
                update({ logoKey: null, logoVariants: [] });
              },
            }}
          />
          <ContentCard
            value={value}
            update={update}
            errors={errors}
            validate={validate}
            siteHost={siteHost}
            skillPool={skillPool}
            mediaBaseUrl={publicBaseUrl}
            onUploadImage={uploadsDisabled ? undefined : uploadDetailsImage}
          />
          <div className="hidden lg:contents">
            <GalleryCard
              slotPrefix="experience"
              title="Gallery"
              description="Photos on the detail page. Drag to reorder — the first photo is the cover."
              footnote="Captions appear under each photo in the lightbox and are read by screen readers. Hover a photo to replace or delete it."
              gallery={value.gallery}
              onChange={(gallery) => update({ gallery })}
              publicBaseUrl={publicBaseUrl}
              disabled={uploadsDisabled}
              editor={galleryEditor}
            />
          </div>
          <SharingCard
            value={value}
            update={update}
            errors={errors}
            validate={validate}
            siteHost={siteHost}
            ownerName={ownerName}
            ogImageUrl={ogImageUrl}
            uploading={ogUploading}
            disabled={uploadsDisabled}
            onPickImage={(file) => void pickOg(file)}
          />
          <VisibilityCard value={value} update={update} />
          {current ? (
            <DangerZoneCard onDelete={() => setConfirmDelete(true)} disabled={!online} />
          ) : null}
        </div>
        <div className="hidden lg:block xl:sticky xl:top-20">
          <PreviewColumn value={value} logoUrl={logoUrl} />
        </div>
      </div>

      {/* Floating SaveBar 100:5372. */}
      <AdminFloatingBar data-testid="experience-save-bar">
        <AdminSaveBar
          state={barState}
          dirtyCount={dirtyCount}
          savedDetail={savedDetail}
          disabled={!online}
          onDiscard={discardAction}
          onSaveDraft={() => void persist("draft")}
          onPublish={() => void persist("publish")}
        />
      </AdminFloatingBar>

      <input {...galleryEditor.replaceInputProps} />
      <DeleteRoleDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        onConfirm={() => void deleteRole()}
      />
    </div>
  );
}

function menuRole(current: AdminExperience) {
  return {
    id: current.id,
    slug: current.published.slug,
    role: current.editing.role,
    company: current.editing.company,
    status: current.status,
    version: current.version,
    showDetailsLink: current.published.showDetailsLink,
    hasDraft: current.hasDraft,
  };
}
