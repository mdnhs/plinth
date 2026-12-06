// client: /admin/projects/new and /[id] editor (163:6719) with live preview, uploads, SaveBar and leave guard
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
import type { ProjectSnapshotRow } from "@/server/db/schema";
import { AdminSaveBar, type AdminSaveBarState } from "@/shared/ui/admin/save-bar";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { StatusBadge } from "@/shared/ui/status-badge";
import { toast } from "@/shared/ui/toast";
import { countDirtyFields, keepLocalEdits, relativeTime, statusMeta } from "../../lib/admin";
import { PROJECT_UPLOAD_MAX_BYTES, uploadProjectImage } from "../../lib/upload";
import {
  PROJECT_LIMITS,
  emptyProjectEditable,
  projectCreateSchema,
  projectEditableSchema,
  projectPublishableSchema,
  type AdminProject,
} from "../../schemas/project";
import { BasicsCard } from "./basics-card";
import { ContentCard } from "./content-card";
import type { CoverFieldProps } from "./cover-field";
import { coverVariantKey } from "./list-parts";
import { MobileProjectEditor } from "./mobile-project-editor";
import { PreviewColumn } from "./preview-column";
import { DeleteProjectDialog, RowMenu, runProjectAction, type RowMenuProject } from "./row-menu";
import { SharingCard } from "./sharing-card";
import { DangerZoneCard, VisibilityCard } from "./visibility-card";

export type ProjectEditorProps = {
  /** The project being edited, or null on `/admin/projects/new`. */
  project: AdminProject | null;
  /** Storage state for a new project (an existing project carries its own). */
  storage?: { configured: boolean; publicBaseUrl: string | null };
  siteHost: string;
  /** For the meta title placeholder (PRJ-041). */
  ownerName: string;
  /** Stack items of the other projects (PRJ-007). */
  stackPool: string[];
  /** The Type select's categories (OD-139). */
  categories: string[];
  /** Published, shown, featured projects besides this one (OD-140). */
  featuredOthers: number;
  /** Server time (ISO) for relative dates. */
  now?: string;
};

type Issue = { path: PropertyKey[]; message: string };

function issuesToErrors(issues: readonly Issue[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".");
    const key = path.startsWith("stack.")
      ? "stack"
      : path.startsWith("gallery.")
        ? "gallery"
        : path;
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}

/** The body of a create: the slug is generated from the name when left empty (PRJ-003, PRJ-008). */
function createBody(value: ProjectSnapshotRow) {
  const { slug, ...rest } = value;
  return slug.trim() ? { ...rest, slug } : rest;
}

function menuProject(current: AdminProject): RowMenuProject {
  return {
    id: current.id,
    name: current.editing.name || "Untitled project",
    status: current.status,
    version: current.version,
    liveSlug: current.published.slug,
    showCaseStudy: current.published.showCaseStudy,
    hasDraft: current.hasDraft,
  };
}

/**
 * The project editor (PRJ-037..PRJ-044, Figma `163:6719`): header, Basics, Content, Gallery, Search & sharing,
 * Visibility and Danger zone cards, the sticky Live preview and Ready to publish column, the floating SaveBar and
 * the unsaved-changes guard ("on this project").
 */
export function ProjectEditor({
  project,
  storage,
  siteHost,
  ownerName,
  stackPool,
  categories,
  featuredOthers,
  now,
}: ProjectEditorProps) {
  const router = useRouter();
  const online = useOnline();
  const register = useUnsavedChanges((s) => s.register);
  const unregister = useUnsavedChanges((s) => s.unregister);
  const discardVersion = useUnsavedChanges((s) => s.discardVersion);
  const clock = useMemo(() => (now ? new Date(now) : new Date()), [now]);

  const [current, setCurrent] = useState<AdminProject | null>(project);
  const initialValue = useMemo(() => project?.editing ?? emptyProjectEditable(), [project]);
  const [value, setValue] = useState<ProjectSnapshotRow>(initialValue);
  const [baseline, setBaseline] = useState<ProjectSnapshotRow>(initialValue);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<{ mode: "draft" | "publish" } | null>(null);
  const [saving, setSaving] = useState(false);
  const [storageMissing, setStorageMissing] = useState(false);
  const [cover, setCover] = useState<{
    uploading: boolean;
    error: string | null;
    fileName: string | null;
  }>({ uploading: false, error: null, fileName: null });
  const [ogUploading, setOgUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  // A save in flight (a ref: two quick clicks before a re-render must not create the project twice).
  const savingRef = useRef(false);

  const isNew = current === null;
  const publicBaseUrl = current?.storagePublicBaseUrl ?? storage?.publicBaseUrl ?? null;
  const storageConfigured =
    (current?.storageConfigured ?? storage?.configured ?? false) && !storageMissing;
  const uploadsDisabled = !storageConfigured || !online;

  const dirtyCount = useMemo(() => countDirtyFields(value, baseline), [value, baseline]);
  const isDirty = dirtyCount > 0;

  // Newer server data for this project (router.refresh, or Next showing this kept-alive page again) replaces a
  // clean form; unsaved edits are never replaced (a save then answers 409 and Reload merges, PRJ-044).
  const [seenProject, setSeenProject] = useState(project);
  if (seenProject !== project) {
    setSeenProject(project);
    if (project && (!current || project.version > current.version) && !isDirty) {
      setCurrent(project);
      setValue(project.editing);
      setBaseline(project.editing);
    }
  }

  useEffect(() => {
    register("projects", { dirtyCount, noun: "project" });
  }, [dirtyCount, register]);
  useEffect(() => () => unregister("projects"), [unregister]);
  // "Discard changes" in the leave dialog resets the local edits.
  const seenDiscard = useRef(discardVersion);
  useEffect(() => {
    if (discardVersion !== seenDiscard.current) {
      seenDiscard.current = discardVersion;
      setValue(baseline);
      setErrors({});
    }
  }, [discardVersion, baseline]);

  const update = useCallback((patch: Partial<ProjectSnapshotRow>) => {
    setValue((prev) => ({ ...prev, ...patch }));
  }, []);

  const validate = useCallback(
    (path: string) => {
      const parsed = (isNew ? projectCreateSchema : projectEditableSchema).safeParse(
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
   * changed since `sent` was sent (typing or an upload finishing during the save is not wiped).
   */
  const applySaved = (saved: AdminProject, sent: ProjectSnapshotRow) => {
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

  /** 409 Reload: the latest project from the server; the owner's unsaved edits stay on top of it. */
  const reloadProject = async (id: string) => {
    const res = await adminFetch<AdminProject>(`/api/admin/projects/${id}`);
    if (!res.ok) {
      showApiErrorToast(res, { subject: "This project" });
      return;
    }
    const before = baselineRef.current;
    setCurrent(res.data);
    setBaseline(res.data.editing);
    setValue((prev) => keepLocalEdits(prev, before, res.data.editing));
  };

  const handleFailure = (
    res: Extract<AdminFetchResult<unknown>, { ok: false }>,
    mode: "draft" | "publish",
    id: string | undefined,
  ) => {
    if (res.kind === "validation") {
      setErrors(res.fieldErrors);
      setSummary({ mode });
      focusFirstError();
      return;
    }
    if (res.kind === "error" && res.code === "slug_taken") {
      setErrors((prev) => ({ ...prev, slug: "Another project already uses this URL" }));
      focusFirstError();
      return;
    }
    showApiErrorToast(res, {
      subject: "This project",
      onReload: id ? () => void reloadProject(id) : () => router.refresh(),
    });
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
            title: "Project published",
            description: "Visitors now see it on the site.",
          },
    );

  const persist = async (mode: "draft" | "publish") => {
    if (!online || savingRef.current) return;
    const sent = value;
    const parsed =
      mode === "publish"
        ? projectPublishableSchema.safeParse({ ...sent, slug: sent.slug || "pending" })
        : isNew
          ? projectCreateSchema.safeParse(createBody(sent))
          : projectEditableSchema.safeParse(sent);
    if (!parsed.success) {
      setErrors(issuesToErrors(parsed.error.issues));
      setSummary({ mode });
      focusFirstError();
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      let target = current;
      let payload = sent;
      if (!target) {
        const created = await adminFetch<AdminProject>("/api/admin/projects", {
          method: "POST",
          json: createBody(sent),
        });
        if (!created.ok) {
          handleFailure(created, mode, undefined);
          return;
        }
        target = created.data;
        // The project exists from here on, even if the publish below fails: later saves go to it, never to a
        // second create, and the URL is its edit page. history.replaceState keeps this editor mounted.
        applySaved(created.data, sent);
        window.history.replaceState(null, "", `/admin/projects/${created.data.id}`);
        if (mode === "draft") {
          savedToast("draft");
          return;
        }
        payload = { ...sent, slug: created.data.editing.slug };
      }
      const res = await adminFetch<AdminProject>(
        `/api/admin/projects/${target.id}/${mode === "draft" ? "draft" : "publish"}`,
        {
          method: mode === "draft" ? "PUT" : "POST",
          json: { version: target.version, project: payload },
        },
      );
      if (!res.ok) {
        handleFailure(res, mode, target.id);
        return;
      }
      applySaved(res.data, payload);
      savedToast(mode);
      if (mode === "publish") router.refresh();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // A saved draft is discarded from the ⋯ menu; the SaveBar's Discard only resets unsaved edits.
  const discard = () => {
    setValue(baseline);
    setErrors({});
    setSummary(null);
  };

  const galleryEditor = useGalleryEditor({
    gallery: value.gallery,
    onChange: (change) => setValue((prev) => ({ ...prev, gallery: change(prev.gallery) })),
    disabled: uploadsDisabled,
    max: PROJECT_LIMITS.gallery,
    maxBytes: PROJECT_UPLOAD_MAX_BYTES.photo,
    upload: (file, onProgress) => uploadProjectImage(file, "photo", onProgress),
    onStorageMissing: () => setStorageMissing(true),
  });

  const pickCover = async (file: File) => {
    if (uploadsDisabled) return;
    setCover({ uploading: true, error: null, fileName: null });
    const result = await uploadProjectImage(file, "cover");
    if (result.ok) {
      setCover({ uploading: false, error: null, fileName: file.name });
      update({ coverKey: result.image.key, coverVariants: result.image.variants });
      return;
    }
    if (result.kind === "storage_not_configured") setStorageMissing(true);
    setCover({ uploading: false, error: result.message, fileName: null });
  };

  const pickOg = async (file: File) => {
    if (uploadsDisabled) return;
    setOgUploading(true);
    const result = await uploadProjectImage(file, "og");
    setOgUploading(false);
    if (result.ok) {
      update({ ogImageKey: result.image.key });
      return;
    }
    if (result.kind === "storage_not_configured") setStorageMissing(true);
    toast({ type: "error", title: "Couldn't upload the image", description: result.message });
  };

  const uploadDetailsImage = useCallback(async (file: File) => {
    const result = await uploadProjectImage(file, "photo");
    if (!result.ok) throw new Error(result.message);
    return { key: result.image.key, width: result.image.width, height: result.image.height };
  }, []);

  const onBack = async (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isDirty) return;
    event.preventDefault();
    if (await useUnsavedChanges.getState().confirmLeave()) router.push("/admin/projects");
  };

  const deleteProject = async () => {
    setConfirmDelete(false);
    if (!current) return;
    if (
      await runProjectAction(menuProject(current), "delete", () => void reloadProject(current.id))
    ) {
      unregister("projects");
      router.push("/admin/projects");
    }
  };

  const title = isNew ? "New project" : baseline.name || "Untitled project";
  const live = current?.status === "published" && current.published.showCaseStudy;
  const coverUrl = mediaUrl(
    publicBaseUrl,
    coverVariantKey(value.coverKey, value.coverVariants, 192),
  );
  const previewCoverUrl = mediaUrl(
    publicBaseUrl,
    coverVariantKey(value.coverKey, value.coverVariants, 64),
  );
  const ogImageUrl = mediaUrl(publicBaseUrl, value.ogImageKey);
  const barState: AdminSaveBarState = saving ? "saving" : isDirty ? "dirty" : "saved";
  const savedDetail = current?.hasDraft
    ? `Draft${current.draftUpdatedAt ? ` · ${relativeTime(current.draftUpdatedAt, clock)}` : ""}`
    : current?.publishedAt
      ? `Published · ${relativeTime(current.publishedAt, clock)}`
      : undefined;
  const errorCount = Object.keys(errors).length;
  const discardAction = isDirty ? discard : undefined;
  const coverProps: CoverFieldProps = {
    url: coverUrl,
    fileName: cover.fileName,
    hasCover: Boolean(value.coverKey),
    uploading: cover.uploading,
    error: cover.error ?? errors.coverKey ?? null,
    invalid: Boolean(errors.coverKey),
    disabled: uploadsDisabled,
    onPick: (file) => void pickCover(file),
    onRemove: () => {
      setCover({ uploading: false, error: null, fileName: null });
      update({ coverKey: null, coverVariants: [] });
    },
  };

  // The mobile app bar's eye (PRJ-052): the public case study of a live project, disabled otherwise. Keyed by this
  // route's pathname, so the next route never shows it.
  const liveSlug = live && current ? current.published.slug : null;
  const pathname = usePathname();
  const setTrailing = useMobileAppBar((s) => s.setTrailing);
  const clearTrailing = useMobileAppBar((s) => s.clearTrailing);
  useEffect(() => {
    setTrailing(
      pathname,
      liveSlug
        ? { href: `/projects/${liveSlug}`, external: true, disabled: false }
        : { disabled: true },
    );
  }, [liveSlug, pathname, setTrailing]);
  useEffect(() => () => clearTrailing(pathname), [clearTrailing, pathname]);

  return (
    <div
      ref={formRef}
      className="relative flex flex-col gap-space-4 pb-[150px] lg:gap-space-6 lg:pb-24"
      data-slot="project-editor"
    >
      {/* Header group 163:6724: back link, then the page header (gap 12). Below lg the app bar has the title. */}
      <div data-slot="project-edit-header" className="hidden flex-col gap-space-3 lg:flex">
        <Link
          href="/admin/projects"
          onClick={onBack}
          className="inline-flex w-fit items-center gap-space-1 rounded-xs text-label-small text-muted-foreground outline-none hover:text-foreground focus-visible:ring-focus"
        >
          <Icon name="arrow-left-01" size={16} />
          All projects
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
                  href={`/projects/${current.published.slug}`}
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
                project={menuProject(current)}
                withEdit={false}
                unsavedEdits={isDirty}
                onReload={() => void reloadProject(current.id)}
                onDone={(action, updated) => {
                  if (action === "delete") {
                    unregister("projects");
                    router.push("/admin/projects");
                  } else if (action === "discard" && updated) {
                    // The saved draft is gone: the form shows the published project (unsaved edits go too, as
                    // the confirm said). OD-125.
                    setCurrent(updated);
                    setBaseline(updated.editing);
                    setValue(updated.editing);
                    setErrors({});
                    setSummary(null);
                    router.refresh();
                  } else {
                    router.refresh();
                    void adminFetch<AdminProject>(`/api/admin/projects/${current.id}`).then(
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
            Storage isn&apos;t configured yet. Configure Cloudflare R2 to upload a cover or photos.
          </span>
          <Link
            href="/admin/settings#storage"
            className="text-label-strong underline underline-offset-4"
          >
            Configure Storage
          </Link>
        </div>
      ) : null}

      {/* Columns 163:6737: form 720 (cards 20 apart) and the 360 preview column, gap 24. */}
      <div className="grid items-start gap-space-6 xl:grid-cols-[minmax(0,720px)_360px]">
        <div data-slot="project-form" className="flex min-w-0 flex-col gap-space-4 lg:gap-space-5">
          {/* Below lg (OD-54) the mobile parts (PRJ-052, OD-144), then the remaining desktop cards (OD-93). */}
          <div className="lg:hidden">
            <MobileProjectEditor
              title={isNew ? "New project" : "Edit project"}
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
              cover={coverProps}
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
            categories={categories}
            featuredOthers={featuredOthers}
            cover={coverProps}
          />
          <ContentCard
            value={value}
            update={update}
            errors={errors}
            validate={validate}
            siteHost={siteHost}
            stackPool={stackPool}
            mediaBaseUrl={publicBaseUrl}
            onUploadImage={uploadsDisabled ? undefined : uploadDetailsImage}
          />
          <div className="hidden lg:contents">
            <GalleryCard
              slotPrefix="project"
              title="Gallery"
              description="Screenshots shown under the case study. Drag to reorder."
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
          <PreviewColumn value={value} coverUrl={previewCoverUrl} />
        </div>
      </div>

      {/* Floating SaveBar 163:6938. */}
      <AdminFloatingBar data-testid="project-save-bar">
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
      <DeleteProjectDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        onConfirm={() => void deleteProject()}
      />
    </div>
  );
}
