// client: the writing editor (98:3312) with autosave, uploads, publish, schedule, preview and the leave guard
"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import {
  adminFetch,
  showApiErrorToast,
  useMobileAppBar,
  useOnline,
  useUnsavedChanges,
  type AdminFetchResult,
} from "@/features/admin-shell/client";
import { mediaUrl } from "@/features/content-editor/client";
import { useKeepFocusedInView } from "@/shared/lib/use-keep-focused-in-view";
import { useLgUp } from "@/shared/lib/use-lg-up";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { toast } from "@/shared/ui/toast";
import {
  bodyWords,
  changedFields,
  draftFieldErrors,
  followsTitle,
  keepLocalEdits,
  publishProblems,
  scheduledToast,
  slugForTitle,
  toDraftPayload,
  type EditorValue,
  type SaveStatus,
} from "../../lib/admin";
import { fileFromImageUrl, uploadBlogImage } from "../../lib/upload";
import {
  emptyPostSnapshot,
  postSlugSchema,
  publishChecks,
  tagKey,
  type AdminPost,
} from "../../schemas/post";
import { LAST_LIST_KEY } from "./blog-admin";
import { ConflictAlert } from "./conflict-alert";
import { CoverDrop } from "./cover-drop";
import { EditorBar } from "./editor-bar";
import { MobileEditorBar, PostSettingsButton } from "./mobile-post-editor";
import { MobileSettingsSheet } from "./mobile-settings-sheet";
import { RowMenu, type PostAction } from "./row-menu";
import { SchedulePopover, ScheduleSheet } from "./schedule-popover";
import { SettingsColumn, type SettingsColumnProps } from "./settings-column";
import { useAutosave, type SaveOutcome } from "./use-autosave";
import { WritingCanvas } from "./writing-canvas";

export type PostEditorProps = {
  /** The post being edited, or null on `/admin/blog/new` (created by the first autosave, BLG-003). */
  post: AdminPost | null;
  /** Storage state for a new post (an existing post carries its own). */
  storage: { configured: boolean; publicBaseUrl: string | null };
  siteHost: string;
  /** For the meta title placeholder "<Title> · <Full name>" (BLG-040). */
  ownerName: string;
  /** The site time zone (OD-189); null while none is stored (the first autosave stores the browser's). */
  zone: string | null;
  /** The pinned post of a new post's pin helper (an existing post carries its own). */
  pinnedOther?: { id: string; title: string } | null;
  /** `?focus=meta-title` (the SEO rule's action, BLG-079). */
  focus?: string | null;
};

type Failure = Extract<AdminFetchResult<unknown>, { ok: false }>;

const FIELD_SELECTOR: Record<string, string> = {
  title: '[data-slot="blog-title"]',
  body: '[data-slot="blog-writing-canvas"] [role="textbox"]',
  excerpt: 'textarea[name="excerpt"]',
  slug: 'input[name="slug"]',
  coverAlt: '[data-slot="blog-cover"] input',
  metaTitle: 'textarea[name="metaTitle"]',
  metaDescription: 'textarea[name="metaDescription"]',
};

/** Still in the page (an opener in the settings sheet's footer is gone once the sheet closed). */
const shown = (el: HTMLElement | null | undefined): el is HTMLElement =>
  Boolean(el && el.isConnected);
/** Shown and can take focus. */
const usable = (el: HTMLElement | null | undefined): el is HTMLElement =>
  shown(el) && !(el as HTMLButtonElement).disabled;

/** The fields that live in the settings column (the sheet below lg, BLG-052). */
const SETTINGS_FIELDS = new Set(["slug", "excerpt", "metaTitle", "metaDescription"]);

/** Published or scheduled once: the slug no longer follows the title (BLG-010, OD-195). */
const everPublic = (post: AdminPost | null) =>
  Boolean(post && (post.status !== "draft" || post.firstPublishedAt));

/** A wire date (an ISO string from the API, a Date from the server page). */
const asDate = (value: Date | string | null | undefined) => (value ? new Date(value) : null);

function coverPreviewKey(value: EditorValue): string | null {
  if (!value.coverKey) return null;
  const medium = value.coverVariants.find((v) => v.width === 960);
  return medium?.key ?? value.coverKey;
}

function browserZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/**
 * The full-page writing editor (BLG-036..BLG-046, Figma `98:3312`): the editor bar, the writing canvas (cover, title,
 * body) and the Post settings column; autosave 2 s after the last change (one save in flight, version carried,
 * paused offline, stopped by a 409 or a 413 with the text kept), Publish (flushes first), Schedule, Preview and the
 * ⋯ menu.
 */
export function PostEditor({
  post,
  storage,
  siteHost,
  ownerName,
  zone: storedZone,
  pinnedOther: pinnedOtherProp = null,
  focus,
}: PostEditorProps) {
  const router = useRouter();
  const online = useOnline();
  const register = useUnsavedChanges((s) => s.register);
  const unregister = useUnsavedChanges((s) => s.unregister);

  const initialValue = useMemo(() => post?.editing ?? emptyPostSnapshot(""), [post]);
  const [current, setCurrent] = useState<AdminPost | null>(post);
  const currentRef = useRef<AdminPost | null>(post);
  const [value, setValue] = useState<EditorValue>(initialValue);
  const valueRef = useRef<EditorValue>(initialValue);
  const [baseline, setBaseline] = useState<EditorValue>(initialValue);
  const lastValidSlug = useRef(initialValue.slug);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // A new post's slug follows its title from the start (BLG-010).
  const [slugFollows, setSlugFollows] = useState(
    () => post === null || followsTitle(initialValue, everPublic(post)),
  );
  const [savedWords, setSavedWords] = useState(post?.wordCount ?? 0);
  const [summary, setSummaryState] = useState<number | null>(null);
  const summaryRef = useRef<number | null>(null);
  const setSummary = useCallback((next: number | null) => {
    summaryRef.current = next;
    setSummaryState(next);
  }, []);
  const [actionConflict, setActionConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [storageMissing, setStorageMissing] = useState(false);
  const [cover, setCover] = useState<{ uploading: boolean; error: string | null }>({
    uploading: false,
    error: null,
  });
  const [og, setOg] = useState<{ uploading: boolean; fileName: string | null }>({
    uploading: false,
    fileName: null,
  });
  const [tagPool, setTagPool] = useState<string[]>([]);
  const zoneSent = useRef(false);
  /** The post was created by this editor's first autosave (it still sits on the /new route). */
  const createdHere = useRef(false);
  /** Bumped after a publish or a discard: a new body editor, so undo cannot bring back a removed image. */
  const [editorEpoch, setEditorEpoch] = useState(0);
  const zone = storedZone ?? browserZone();
  // Below lg (BLG-052): the settings column is a bottom sheet and the editor bar the docked Mobile Action Bar. Null
  // until the browser knows: both layouts render, each hidden by CSS on the other side.
  const lgUp = useLgUp();
  const mobile = lgUp === false;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scheduleSheetOpen, setScheduleSheetOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  // The focused field stays in view above the on-screen keyboard (BLG-053).
  const dockedBar = useCallback(
    () =>
      rootRef.current?.querySelector<HTMLElement>('[data-testid="blog-mobile-action-bar"]') ?? null,
    [],
  );
  useKeepFocusedInView(mobile, rootRef, dockedBar);

  /*
   * The settings and schedule sheets open from state (no Radix trigger), so on close focus goes back here (BLG-052):
   * to the control that opened them when it is still shown and enabled, else to Post settings (the settings sheet) or
   * the docked bar's Schedule / Unschedule link (the schedule sheet). A target that is disabled while an action runs
   * (the link during a schedule request) gets focus once the action ends.
   */
  const settingsOpener = useRef<HTMLElement | null>(null);
  const scheduleOpener = useRef<HTMLElement | null>(null);
  const pendingFocus = useRef<(() => HTMLElement | null) | null>(null);
  const settingsButton = useCallback(
    () =>
      rootRef.current?.querySelector<HTMLElement>('[data-slot="blog-mobile-settings-button"]') ??
      null,
    [],
  );
  const dockLink = () =>
    dockedBar()?.querySelector<HTMLElement>('[data-slot="mobile-action-bar-link"]') ?? null;
  const settingsReturn = () =>
    shown(settingsOpener.current) ? settingsOpener.current : settingsButton();
  const scheduleReturn = () =>
    shown(scheduleOpener.current) ? scheduleOpener.current : (dockLink() ?? settingsButton());
  const returnFocus = (event: Event, pick: () => HTMLElement | null) => {
    event.preventDefault();
    const target = pick();
    if (usable(target)) target.focus();
    else if (busy) pendingFocus.current = pick;
    else settingsButton()?.focus();
  };
  useEffect(() => {
    if (busy) return;
    const pick = pendingFocus.current;
    if (!pick) return;
    pendingFocus.current = null;
    // Only when nothing took focus meanwhile.
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const target = pick();
    if (usable(target)) target.focus();
    else settingsButton()?.focus();
  }, [busy, settingsButton]);
  const openSettings = (opener: Element | null) => {
    settingsOpener.current =
      opener instanceof HTMLElement && opener !== document.body ? opener : null;
    setSettingsOpen(true);
  };

  const isNew = current === null;
  const status = current?.status ?? "draft";
  const publicBaseUrl = current?.storagePublicBaseUrl ?? storage.publicBaseUrl;
  const storageConfigured = (current?.storageConfigured ?? storage.configured) && !storageMissing;
  const uploadsDisabled = !storageConfigured || !online;
  const words = useMemo(() => bodyWords(value.body), [value.body]);
  const checks = useMemo(() => publishChecks(value, words), [value, words]);
  const blocked = checks.some((c) => c.blocking && !c.met) || words === 0;
  const pinnedOther = current ? current.pinnedOther : pinnedOtherProp;

  /** Takes a server answer: version and baseline from it; what the owner changed since `sent` stays. */
  const apply = useCallback((saved: AdminPost, sent: EditorValue | null) => {
    currentRef.current = saved;
    setCurrent(saved);
    setBaseline(saved.editing);
    lastValidSlug.current = saved.editing.slug;
    setSavedWords(saved.wordCount);
    const next = sent ? keepLocalEdits(valueRef.current, sent, saved.editing) : saved.editing;
    valueRef.current = next;
    setValue(next);
  }, []);

  const outcomeOf = useCallback((res: Failure): SaveOutcome => {
    if (res.kind === "version_conflict") return "conflict";
    if (res.kind === "error" && (res.status === 413 || res.code === "payload_too_large")) {
      return "too_large";
    }
    if (res.kind === "validation") {
      setErrors((prev) => ({ ...prev, ...res.fieldErrors }));
      return "invalid";
    }
    return "error";
  }, []);

  /** One draft save (BLG-041): creates the post on the first one (BLG-003), then `PUT …/draft` with the version. */
  const save = useCallback(async (): Promise<SaveOutcome> => {
    const local = draftFieldErrors(valueRef.current);
    delete local.slug;
    if (Object.keys(local).length > 0) {
      setErrors((prev) => ({ ...prev, ...local }));
      return "invalid";
    }
    let target = currentRef.current;
    if (!target) {
      const created = await adminFetch<{ post: AdminPost }>("/api/admin/blog", {
        method: "POST",
        json: {},
      });
      if (!created.ok) return outcomeOf(created);
      target = created.data.post;
      currentRef.current = target;
      setCurrent(target);
      createdHere.current = true;
      lastValidSlug.current = target.editing.slug;
      // The post exists from here on: its URL replaces /new and this editor stays mounted.
      window.history.replaceState(null, "", `/admin/blog/${target.id}`);
    }
    const sent = toDraftPayload(valueRef.current, lastValidSlug.current);
    const sendZone = !zoneSent.current;
    const res = await adminFetch<{ post: AdminPost }>(`/api/admin/blog/${target.id}/draft`, {
      method: "PUT",
      json: {
        version: target.version,
        post: sent,
        ...(sendZone ? { timeZone: browserZone() } : {}),
      },
    });
    if (!res.ok) return outcomeOf(res);
    zoneSent.current = true;
    apply(res.data.post, sent);
    // Saved: field errors go, except a still-invalid typed slug and, after a blocked Publish, what still blocks it.
    setErrors((prev) => {
      const next: Record<string, string> = {};
      if (prev.slug && !postSlugSchema.safeParse(valueRef.current.slug).success)
        next.slug = prev.slug;
      if (summaryRef.current !== null) {
        const problems = publishProblems(valueRef.current, bodyWords(valueRef.current.body));
        for (const [key, message] of Object.entries(problems)) if (prev[key]) next[key] = message;
      }
      return next;
    });
    return "ok";
  }, [apply, outcomeOf]);

  const autosave = useAutosave({ save, delay: 2000, online });

  // The leave guard (BLG-041): a pending, failed or stopped save asks first.
  const unsaved =
    autosave.pending ||
    autosave.status === "error" ||
    autosave.status === "conflict" ||
    autosave.status === "too_large";
  const dirtyCount = unsaved ? Math.max(1, changedFields(value, baseline)) : 0;
  useEffect(() => {
    register("blog", { dirtyCount, noun: "post" });
  }, [dirtyCount, register]);
  useEffect(() => () => unregister("blog"), [unregister]);

  const update = useCallback(
    (patch: Partial<EditorValue>) => {
      const next = { ...valueRef.current, ...patch };
      valueRef.current = next;
      setValue(next);
      autosave.change();
    },
    [autosave],
  );

  const onTitleChange = (title: string) => {
    update(slugFollows ? { title, slug: slugForTitle(title) } : { title });
    setErrors((prev) => {
      const next = { ...prev };
      delete next.title;
      return next;
    });
  };

  const onFieldBlur = useCallback(
    (field: keyof EditorValue) => {
      const local = draftFieldErrors(valueRef.current);
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        if (local[field]) next[field] = local[field];
        return next;
      });
      // A settings field saves when it loses focus (BLG-041).
      queueMicrotask(() => void autosave.flush());
    },
    [autosave],
  );

  const updateSlug = (patch: Partial<EditorValue>) => {
    if ("slug" in patch) setSlugFollows(false);
    update(patch);
  };

  // Tag suggestions: the tags in use, most used first (BLG-039).
  useEffect(() => {
    let live = true;
    void adminFetch<{ tags: string[] }>("/api/admin/blog/tags").then((res) => {
      if (live && res.ok) setTagPool(res.data.tags);
    });
    return () => {
      live = false;
    };
  }, []);
  const tagSuggestions = useCallback(
    (typed: string) => {
      const present = new Set(valueRef.current.tags.map(tagKey));
      const needle = tagKey(typed);
      return tagPool
        .filter((tag) => !present.has(tagKey(tag)) && (!needle || tagKey(tag).includes(needle)))
        .slice(0, 3);
    },
    [tagPool],
  );

  /**
   * Scrolls a field into view and focuses it. Below lg a settings field first opens the settings sheet; the field is
   * looked up again on the next frames until the sheet has mounted it.
   */
  const focusField = useCallback(
    (field: string) => {
      if (mobile && SETTINGS_FIELDS.has(field) && !settingsOpen) {
        // A blocked Publish (or ?focus=) opens the sheet: it returns focus to that control when it closes.
        const active = document.activeElement;
        settingsOpener.current =
          active instanceof HTMLElement && active !== document.body ? active : null;
        setSettingsOpen(true);
      }
      let tries = 0;
      const attempt = () => {
        const el = document.querySelector<HTMLElement>(FIELD_SELECTOR[field] ?? "");
        if (!el && tries++ < 20) {
          requestAnimationFrame(attempt);
          return;
        }
        el?.scrollIntoView?.({ block: "center" });
        el?.focus();
      };
      requestAnimationFrame(attempt);
    },
    [mobile, settingsOpen],
  );

  // `?focus=meta-title` (BLG-079): the SEO rule's "Shorten title" lands on Meta title (in the sheet below lg). Run
  // once the layout is known.
  const focusedOnce = useRef(false);
  useEffect(() => {
    if (focus !== "meta-title" || lgUp === null || focusedOnce.current) return;
    focusedOnce.current = true;
    if (mobile) {
      // The sheet opens from the next frame (no state change inside the effect itself).
      requestAnimationFrame(() => focusField("metaTitle"));
      return;
    }
    const field = document.getElementById("blog-meta-title");
    field?.scrollIntoView?.({ block: "center" });
    field?.focus();
  }, [focus, lgUp, mobile, focusField]);

  /** Blocking checks (BLG-042): the first failing field gets focus and the summary names how many. */
  const blockedNow = (): boolean => {
    const problems = publishProblems(valueRef.current, bodyWords(valueRef.current.body));
    const fields = Object.keys(problems);
    if (fields.length === 0) return false;
    setErrors((prev) => ({ ...prev, ...problems }));
    setSummary(fields.length);
    focusField(fields[0]!);
    return true;
  };

  const actionFailed = (res: Failure) => {
    if (res.kind === "version_conflict") {
      // The owner's own action got it: the alert's Reload takes focus (C1).
      setActionConflict(true);
      return;
    }
    if (res.kind === "validation") {
      setErrors((prev) => ({ ...prev, ...res.fieldErrors }));
      const fields = Object.keys(res.fieldErrors);
      setSummary(fields.length);
      if (fields[0]) focusField(fields[0]);
      return;
    }
    if (res.kind === "error" && res.code === "slug_taken") {
      setErrors((prev) => ({ ...prev, slug: "Another post already uses this URL" }));
      focusField("slug");
      return;
    }
    if (res.kind === "error" && res.code === "already_published") {
      toast({ type: "error", title: "This post is already on the site", description: res.message });
      return;
    }
    showApiErrorToast(res, { subject: "This post" });
  };

  /**
   * What an action acts on (I1): autosave flushed first, then the saved state as sent and the change counter at that
   * moment. Null when the flush did not save everything (offline, a field to fix, a stopped autosave).
   */
  type Snapshot = { sent: EditorValue; seq: number; target: AdminPost };
  const snapshot = async (): Promise<Snapshot | null> => {
    if (!(await autosave.flush())) {
      // The action needs the post saved first: say why it did not run (fix round 2, N1).
      const why = {
        too_large: "Not done: this post is too large to save. Shorten it first.",
        conflict: "Not done: this post changed in another tab. Reload first.",
        invalid: "Not done: fix the highlighted field first.",
        offline: "Not done: you're offline.",
        error: "Not done: the post couldn't be saved first. Retry the save.",
      }[autosave.blockReason() ?? "error"];
      toast({ type: "error", title: why });
      return null;
    }
    const target = currentRef.current;
    if (!target) return null;
    return {
      sent: toDraftPayload(valueRef.current, lastValidSlug.current),
      seq: autosave.revision(),
      target,
    };
  };

  /**
   * Takes an action's answer without losing what the owner typed while it was in flight: the fields changed since the
   * snapshot keep the local value (keepLocalEdits), autosave counts the snapshot as saved and re-arms for the rest.
   */
  const settle = (saved: AdminPost, snap: Snapshot) => {
    apply(saved, snap.sent);
    autosave.settled(snap.seq);
    if (saved.status !== "draft") setEditorEpoch((n) => n + 1);
    setActionConflict(false);
    setSummary(null);
    setErrors({});
    setSlugFollows(followsTitle(saved.editing, everPublic(saved)));
    // A post created in this editor still sits on the /new route (history.replaceState): refreshing that route
    // would mount a fresh, empty editor, so only an editor opened at /admin/blog/<id> refreshes its server data.
    if (!createdHere.current) router.refresh();
  };

  const publish = async () => {
    if (!online || busy) return;
    if (blockedNow()) return;
    setBusy(true);
    try {
      const snap = await snapshot();
      if (!snap) return;
      const res = await adminFetch<{ post: AdminPost }>(
        `/api/admin/blog/${snap.target.id}/publish`,
        {
          method: "POST",
          json: { version: snap.target.version },
        },
      );
      if (!res.ok) {
        actionFailed(res);
        return;
      }
      settle(res.data.post, snap);
      const slug = res.data.post.published.slug;
      toast({
        type: "success",
        title: "Post published",
        action: {
          label: "View",
          onClick: () => window.open(`/blog/${slug}`, "_blank", "noopener"),
        },
      });
    } finally {
      setBusy(false);
    }
  };

  const schedule = async (at: string) => {
    if (!online || busy) return;
    if (blockedNow()) return;
    setBusy(true);
    try {
      const snap = await snapshot();
      if (!snap) return;
      const res = await adminFetch<{ post: AdminPost }>(
        `/api/admin/blog/${snap.target.id}/schedule`,
        {
          method: "POST",
          json: { version: snap.target.version, at },
        },
      );
      if (!res.ok) {
        if (res.kind === "validation" && res.fieldErrors.at) {
          toast({ type: "error", title: res.fieldErrors.at });
          return;
        }
        actionFailed(res);
        return;
      }
      settle(res.data.post, snap);
      toast({ type: "success", title: scheduledToast(at, zone) });
    } finally {
      setBusy(false);
    }
  };

  const unschedule = async () => {
    if (busy || !online) return;
    setBusy(true);
    try {
      const snap = await snapshot();
      if (!snap) return;
      const res = await adminFetch<{ post: AdminPost }>(
        `/api/admin/blog/${snap.target.id}/unschedule`,
        { method: "POST", json: { version: snap.target.version } },
      );
      if (!res.ok) {
        actionFailed(res);
        return;
      }
      settle(res.data.post, snap);
      toast({ type: "success", title: "Post unscheduled" });
    } finally {
      setBusy(false);
    }
  };

  // The ⋯ actions act on the flushed state with the current version (I1); the snapshot is kept for their answer.
  const menuSnap = useRef<Snapshot | null>(null);

  /** Preview (BLG-044): saves first, then opens the preview in a new tab (opened at once, so no popup blocker). */
  const preview = async () => {
    const tab = window.open("about:blank", "_blank");
    const saved = await autosave.flush();
    const target = currentRef.current;
    if (!saved || !target) {
      tab?.close();
      return;
    }
    if (tab) tab.location.href = `/admin/blog/${target.id}/preview`;
    else window.open(`/admin/blog/${target.id}/preview`, "_blank");
  };

  // The app bar's eye calls the latest preview (it closes over the current post and autosave).
  const previewRef = useRef(preview);
  useEffect(() => {
    previewRef.current = preview;
  });

  /** 409 Reload (BLG-041): the latest post from the server replaces the editor; autosave runs again. */
  const reload = async () => {
    const target = currentRef.current;
    if (!target) return;
    const res = await adminFetch<{ post: AdminPost }>(`/api/admin/blog/${target.id}`);
    if (!res.ok) {
      showApiErrorToast(res, { subject: "This post" });
      return;
    }
    apply(res.data.post, null);
    autosave.reset();
    setActionConflict(false);
    setErrors({});
    setSummary(null);
  };

  const onBack = async (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    let href = "/admin/blog";
    try {
      href += sessionStorage.getItem(LAST_LIST_KEY) ?? "";
    } catch {}
    if (await useUnsavedChanges.getState().confirmLeave()) {
      unregister("blog");
      router.push(href);
    }
  };

  const pickCover = async (file: File) => {
    if (uploadsDisabled) return;
    setCover({ uploading: true, error: null });
    const result = await uploadBlogImage(file, "cover");
    if (result.ok) {
      setCover({ uploading: false, error: null });
      update({ coverKey: result.image.key, coverVariants: result.image.variants });
      return;
    }
    if (result.kind === "storage_not_configured") setStorageMissing(true);
    setCover({ uploading: false, error: result.message });
  };

  const pickCoverUrl = async (url: string) => {
    if (uploadsDisabled) return;
    setCover({ uploading: true, error: null });
    const file = await fileFromImageUrl(url);
    if (!file) {
      setCover({
        uploading: false,
        error: "Couldn't load that image link. Download the image and drop the file instead.",
      });
      return;
    }
    await pickCover(file);
  };

  const pickOg = async (file: File) => {
    if (uploadsDisabled) return;
    setOg({ uploading: true, fileName: null });
    const result = await uploadBlogImage(file, "og");
    if (result.ok) {
      setOg({ uploading: false, fileName: file.name });
      update({ ogImageKey: result.image.key });
      queueMicrotask(() => void autosave.flush());
      return;
    }
    setOg({ uploading: false, fileName: null });
    if (result.kind === "storage_not_configured") setStorageMissing(true);
    toast({ type: "error", title: "Couldn't upload the image", description: result.message });
  };

  const uploadInline = useCallback(async (file: File) => {
    const result = await uploadBlogImage(file, "inline");
    if (!result.ok) {
      if (result.kind === "storage_not_configured") setStorageMissing(true);
      throw new Error(result.message);
    }
    return { key: result.image.key, width: result.image.width, height: result.image.height };
  }, []);

  const conflict = actionConflict || autosave.status === "conflict";
  const tooLarge = autosave.status === "too_large";
  const stopped = conflict || tooLarge;

  const saveStatus: SaveStatus = (() => {
    if (conflict) return { kind: "conflict" };
    if (tooLarge) return { kind: "too_large" };
    if (!online && autosave.pending) return { kind: "offline" };
    switch (autosave.status) {
      case "saving":
        return { kind: "saving" };
      case "error":
        return { kind: "error" };
      case "offline":
        return { kind: "offline" };
      case "dirty":
        return { kind: "dirty" };
      case "saved":
        return { kind: "saved", savedAt: autosave.savedAt ?? new Date(), words: savedWords };
      default: {
        const at = asDate(current?.draftUpdatedAt) ?? asDate(current?.updatedAt);
        return current && at ? { kind: "saved", savedAt: at, words: savedWords } : { kind: "idle" };
      }
    }
  })();

  // The mobile app bar's eye is Preview (BLG-052): keyed by this route's pathname, so the next route never shows it.
  const pathname = usePathname();
  const setTrailing = useMobileAppBar((s) => s.setTrailing);
  const clearTrailing = useMobileAppBar((s) => s.clearTrailing);
  const previewOff = !online || stopped || (isNew && !autosave.pending);
  useEffect(() => {
    setTrailing(pathname, {
      disabled: previewOff,
      onClick: () => void previewRef.current(),
    });
  }, [pathname, previewOff, setTrailing]);
  useEffect(() => () => clearTrailing(pathname), [clearTrailing, pathname]);

  const published = status === "published";
  const hasChanges = Boolean(current?.hasDraft) || autosave.pending;
  const publishLabel = published ? "Publish changes" : "Publish";
  const publishDisabled =
    !online || busy || stopped || (published && !hasChanges) || (isNew && !autosave.pending);

  const scheduleControl = published ? null : status === "scheduled" ? (
    <Button
      variant="outline"
      leadingIcon="calendar-03"
      data-slot="blog-editor-unschedule"
      disabled={!online || busy || stopped}
      onClick={() => void unschedule()}
    >
      Unschedule
    </Button>
  ) : (
    <SchedulePopover
      zone={zone}
      open={scheduleOpen}
      onOpenChange={setScheduleOpen}
      onSchedule={(at) => void schedule(at)}
      trigger={
        <Button
          variant="outline"
          leadingIcon="calendar-03"
          data-slot="blog-editor-schedule"
          className="min-w-[116px]"
          disabled={!online || busy || stopped || (isNew && !autosave.pending)}
        >
          Schedule
        </Button>
      }
    />
  );

  const menu = current ? (
    <RowMenu
      withEdit={false}
      unsavedEdits={autosave.pending}
      disabled={!online}
      post={{
        id: current.id,
        title: value.title,
        status: current.status,
        version: current.version,
        slug: current.published.slug,
        hasDraft: current.hasDraft,
      }}
      onReload={() => void reload()}
      // A 409 shows the conflict alert and keeps the text, never a reload that drops it (I2).
      onConflict={() => setActionConflict(true)}
      prepare={async (action) => {
        const live = currentRef.current;
        if (!live) return null;
        // Discard draft and Delete throw the local edits away: no save first, so a stopped or refused autosave
        // (413, 409, a field to fix) never blocks them; they act on the version the editor holds (N1).
        if (action === "discard" || action === "delete") {
          menuSnap.current = null;
          return {
            id: live.id,
            title: valueRef.current.title,
            status: live.status,
            version: live.version,
            slug: live.published.slug,
            hasDraft: live.hasDraft,
          };
        }
        if (!online) {
          toast({ type: "error", title: "Not done: you're offline." });
          return null;
        }
        const snap = await snapshot();
        menuSnap.current = snap;
        if (!snap) return null;
        return {
          id: snap.target.id,
          title: snap.sent.title,
          status: snap.target.status,
          version: snap.target.version,
          slug: snap.target.published.slug,
          hasDraft: snap.target.hasDraft,
        };
      }}
      onDone={(action: PostAction, updated) => {
        if (action === "delete") {
          unregister("blog");
          router.push("/admin/blog");
          return;
        }
        if (action === "discard" && updated) {
          // The server's post for every field: the discard already removed the old draft's own images, so nothing
          // typed before or during it may be saved again (N2); a new body editor drops the undo history.
          apply(updated, null);
          autosave.reset();
          setActionConflict(false);
          setSummary(null);
          setErrors({});
          setSlugFollows(followsTitle(updated.editing, everPublic(updated)));
          setEditorEpoch((n) => n + 1);
          if (!createdHere.current) router.refresh();
          return;
        }
        const snap = menuSnap.current;
        menuSnap.current = null;
        // Duplicate answers the copy: this post is unchanged, its flushed state is saved.
        if (action === "duplicate") {
          if (snap) autosave.settled(snap.seq);
          return;
        }
        if (updated && snap) settle(updated, snap);
      }}
    />
  ) : null;

  const mobileBar = (
    <MobileEditorBar
      status={saveStatus}
      onRetry={() => void autosave.retry()}
      schedule={
        published
          ? null
          : status === "scheduled"
            ? { label: "Unschedule", onClick: () => void unschedule() }
            : {
                label: "Schedule",
                onClick: (event?: { currentTarget: EventTarget | null }) => {
                  const opener = event?.currentTarget;
                  scheduleOpener.current = opener instanceof HTMLElement ? opener : null;
                  setScheduleSheetOpen(true);
                },
              }
      }
      publishLabel={publishLabel}
      publishBlocked={blocked && !(published && !hasChanges)}
      disabled={publishDisabled}
      onPublish={() => void publish()}
    />
  );

  const pinHelper =
    value.pinned && pinnedOther && pinnedOther.id !== current?.id
      ? `Replaces “${pinnedOther.title || "Untitled post"}” as the pinned post when you publish or schedule.`
      : null;

  const coverUrl = mediaUrl(publicBaseUrl, coverPreviewKey(value));
  const ogImageUrl = mediaUrl(publicBaseUrl, value.ogImageKey);

  const alerts = (
    <>
      {conflict ? (
        <ConflictAlert
          kind="conflict"
          focusOnShow={actionConflict}
          hasLocalEdits={autosave.pending || changedFields(value, baseline) > 0}
          onReload={() => void reload()}
          onRetry={() => void autosave.retry()}
        />
      ) : null}
      {tooLarge ? (
        <ConflictAlert
          kind="too_large"
          onReload={() => void reload()}
          onRetry={() => void autosave.retry()}
        />
      ) : null}
      {summary && blocked ? (
        <div
          role="alert"
          data-slot="blog-publish-summary"
          className="flex items-center gap-space-2-5 rounded-lg border border-destructive-border bg-destructive-subtle px-space-3-5 py-space-2-5 text-caption leading-4 text-destructive-strong"
        >
          <Icon name="alert-circle" size={16} />
          {`Fix ${summary} ${summary === 1 ? "thing" : "things"} before publishing`}
        </div>
      ) : null}
    </>
  );

  const settings: Omit<SettingsColumnProps, "variant"> = {
    value,
    update: updateSlug,
    onFieldBlur,
    errors,
    status,
    statusCaption: status !== "draft" && current?.hasDraft ? "Unpublished changes" : null,
    menu,
    siteHost,
    ownerName,
    zone,
    tagSuggestions,
    pinHelper,
    ogImageUrl,
    ogFileName: og.fileName,
    ogUploading: og.uploading,
    uploadsDisabled,
    storageMissing: !storageConfigured,
    onPickOg: (file) => void pickOg(file),
    checks,
    checksHighlighted: summary !== null && blocked,
    disabled: false,
  };

  return (
    <div
      ref={rootRef}
      data-slot="blog-editor"
      // Below lg the docked action bar (about 110 high) must not cover the end of the body, nor an overlaying keyboard
      // (`--keyboard-inset`, set while it is open).
      className="flex flex-col pb-[calc(150px+var(--keyboard-inset,0px))] lg:-mx-space-10 lg:-mt-space-8 lg:-mb-space-12 lg:pb-0"
    >
      {/* The editor has no page header (BLG-036); the page heading is for assistive technology. */}
      <h1 className="sr-only">{isNew ? "New post" : "Edit post"}</h1>
      {lgUp !== false ? (
        <EditorBar
          backHref="/admin/blog"
          onBack={(event) => void onBack(event)}
          status={saveStatus}
          onRetry={() => void autosave.retry()}
          onPreview={() => void preview()}
          previewDisabled={previewOff}
          schedule={scheduleControl}
          publishLabel={publishLabel}
          publishBlocked={blocked && !(published && !hasChanges)}
          publishDisabled={publishDisabled}
          onPublish={() => void publish()}
        />
      ) : null}
      <div
        data-slot="blog-editor-body"
        className="flex items-stretch max-lg:flex-col max-lg:gap-space-6"
      >
        <WritingCanvas
          cover={
            <>
              {alerts}
              <CoverDrop
                url={coverUrl}
                alt={value.coverAlt}
                altError={errors.coverAlt}
                onAltChange={(coverAlt) => update({ coverAlt })}
                onAltBlur={() => onFieldBlur("coverAlt")}
                uploading={cover.uploading}
                error={cover.error}
                disabled={uploadsDisabled}
                storageMissing={!storageConfigured}
                onFile={(file) => void pickCover(file)}
                onUrl={(url) => void pickCoverUrl(url)}
                onRemove={() => {
                  setCover({ uploading: false, error: null });
                  update({ coverKey: null, coverVariants: [], coverAlt: "" });
                }}
              />
            </>
          }
          title={value.title}
          titleError={errors.title}
          onTitleChange={onTitleChange}
          body={value.body}
          onBodyChange={(body) => {
            if (JSON.stringify(body) === JSON.stringify(valueRef.current.body)) return;
            update({ body });
            setErrors((prev) => {
              if (!prev.body) return prev;
              const next = { ...prev };
              delete next.body;
              return next;
            });
          }}
          onUploadImage={uploadsDisabled ? undefined : uploadInline}
          mediaBaseUrl={publicBaseUrl}
          editorKey={editorEpoch}
        />
        <div className="lg:hidden">
          <PostSettingsButton onClick={(event) => openSettings(event.currentTarget)} />
        </div>
        {lgUp !== false ? <SettingsColumn {...settings} /> : null}
      </div>
      {/* Below lg (BLG-052): the docked Mobile Action Bar where the tab bar was (the editor route hides it). */}
      {lgUp !== true ? (
        <div
          data-testid="blog-mobile-action-bar"
          className="fixed inset-x-0 bottom-0 z-30 lg:hidden"
        >
          {mobileBar}
        </div>
      ) : null}
      {mobile ? (
        <>
          <MobileSettingsSheet
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            onCloseAutoFocus={(event) => returnFocus(event, settingsReturn)}
            settings={settings}
            footer={mobileBar}
          />
          <ScheduleSheet
            zone={zone}
            open={scheduleSheetOpen}
            onOpenChange={setScheduleSheetOpen}
            onCloseAutoFocus={(event) => returnFocus(event, scheduleReturn)}
            onSchedule={(at) => void schedule(at)}
          />
        </>
      ) : null}
    </div>
  );
}
