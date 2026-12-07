// client: page state, the ?edit=/?group= sheet URL state (nuqs), both reorders, the group dialogs and the Display card saves of /admin/stack
"use client";

import { usePathname, useRouter } from "next/navigation";
import { parseAsString, useQueryStates } from "nuqs";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  adminFetch,
  selectDirtyTotal,
  showApiErrorToast,
  useMobileAppBar,
  useOnline,
  useUnsavedChanges,
  type AdminFetchResult,
} from "@/features/admin-shell/client";
import type { UploadDeps } from "@/features/content-editor/client";
import { createSerialSaves, useSerialSaves, type SerialSaves } from "@/shared/lib/use-serial-saves";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { toast } from "@/shared/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";
import { missingLogosBanner, preselectedGroup, sheetUrlChange } from "../../lib/admin";
import type {
  AdminGroup,
  AdminTechStack,
  AdminTechnology,
  DisplaySettings,
} from "../../schemas/tech-stack";
import { DisplayCard } from "./display-card";
import { GroupCard } from "./group-card";
import { DeleteGroupDialog, GroupDialog } from "./group-dialog";
import { MissingLogosBanner } from "./missing-logos-banner";
import { MobileGroupActions } from "./mobile-tech-stack";
import { TechnologySheet, goneToast } from "./technology-sheet";
import { useGroupReorder } from "./use-tech-stack-reorder";

type Failure = Extract<AdminFetchResult<unknown>, { ok: false }>;

const urlKeys = { edit: parseAsString, group: parseAsString };

/** Focusable and shown (not inside a `display: none` layout). */
const visible = (el: HTMLElement | null | undefined): el is HTMLElement =>
  Boolean(el?.isConnected && (el.checkVisibility?.() ?? true));

/** `current` put in the id order of `order` (ids it does not hold are skipped; its other items keep the end). */
function inOrder<T extends { id: string }>(current: readonly T[], order: readonly string[]): T[] {
  const byId = new Map(current.map((item) => [item.id, item]));
  const ordered = order.flatMap((id) => {
    const item = byId.get(id);
    return item ? [item] : [];
  });
  return [...ordered, ...current.filter((item) => !order.includes(item.id))];
}

const conflictLike = (res: Failure) =>
  res.kind === "version_conflict" || (res.kind === "error" && res.code === "order_mismatch");

type GroupDialogState =
  | { kind: "add"; open: boolean }
  | { kind: "rename"; groupId: string; open: boolean }
  | { kind: "delete"; groupId: string; open: boolean };

export type TechStackAdminProps = {
  initial: AdminTechStack;
  /** Upload dependencies (tests). */
  uploadDeps?: UploadDeps;
};

/**
 * `/admin/stack` (TEC-030..TEC-044, Figma `97:2615` Content `97:2759`): the page header, the Missing logos banner, the
 * group cards (handle reorder, ⋯ menu, tiles with their own reorder, the Add tile) and the Display card. Order and
 * settings saves run one after the other (`useSerialSaves`; a failed one reverts and drops the queued ones; a 409
 * reverts and reads the page again); the page keeps the highest order versions it has seen. The technology editor is
 * the side sheet whose open state is `?edit=<id>` / `?edit=new&group=<id>`.
 */
export function TechStackAdmin({ initial, uploadDeps }: TechStackAdminProps) {
  const router = useRouter();
  const online = useOnline();
  const [{ edit, group: groupParam }, setUrl] = useQueryStates(urlKeys, { history: "push" });
  const [groups, setGroups] = useState(initial.groups);
  const groupsRef = useRef(groups);
  useEffect(() => {
    groupsRef.current = groups;
  }, [groups]);
  const [settings, setSettings] = useState(initial.settings);
  const settingsRef = useRef(settings);
  const [storage, setStorage] = useState({
    configured: initial.storageConfigured,
    publicBaseUrl: initial.storagePublicBaseUrl,
  });

  // Versions the next writes send (refs: queued saves each send the version the one before returned). The highest
  // version seen is kept (`Math.max`), so a late answer never lowers it.
  const groupsVersion = useRef(initial.groupsVersion);
  const groupVersions = useRef(new Map(initial.groups.map((g) => [g.id, g.version])));
  const settingsVersion = useRef(initial.settingsVersion);
  const bumpGroup = (id: string, version: number) =>
    groupVersions.current.set(id, Math.max(groupVersions.current.get(id) ?? 0, version));
  const pendingSaves = useRef(0);

  /** Takes a full server read (a reload after a 409, or a fresh page render) as the truth. */
  const takeAll = useCallback((data: AdminTechStack) => {
    groupsRef.current = data.groups;
    setGroups(data.groups);
    settingsRef.current = data.settings;
    setSettings(data.settings);
    setStorage({ configured: data.storageConfigured, publicBaseUrl: data.storagePublicBaseUrl });
    groupsVersion.current = data.groupsVersion;
    groupVersions.current = new Map(data.groups.map((g) => [g.id, g.version]));
    settingsVersion.current = data.settingsVersion;
  }, []);

  // A server render that lands later (`router.refresh()` after a write) is taken only when nothing local is
  // queued and it is not older than what the page already holds.
  useEffect(() => {
    if (pendingSaves.current > 0) return;
    if (initial.groupsVersion < groupsVersion.current) return;
    if (initial.settingsVersion < settingsVersion.current) return;
    if (initial.groups.some((g) => g.version < (groupVersions.current.get(g.id) ?? 0))) return;
    takeAll(initial);
  }, [initial, takeAll]);

  const reloadAll = useCallback(async () => {
    const fresh = await adminFetch<AdminTechStack>("/api/admin/tech-stack");
    if (fresh.ok) takeAll(fresh.data);
    return fresh.ok ? fresh.data : null;
  }, [takeAll]);

  // ----- The technology sheet (TEC-038) -----

  const allTechnologies = (list: readonly AdminGroup[]) => list.flatMap((g) => g.technologies);
  const knownKey = (key: string | null, list: readonly AdminGroup[]) =>
    key !== null &&
    (key === "new" ? list.length > 0 : allTechnologies(list).some((t) => t.id === key));
  const [openKey, setOpenKey] = useState<string | null>(() =>
    knownKey(edit, initial.groups) ? edit : null,
  );
  const [focusUpload, setFocusUpload] = useState(false);
  // URL sync (TEC-038): what the page last wrote, every value it wrote, whether the change came from Back / Forward
  // and when it last refreshed, so a refresh that lands late cannot rewrite the sheet state (`sheetUrlChange`).
  const lastUrl = useRef<string | null>(edit);
  const writtenUrls = useRef(new Set<string | null>([edit]));
  const popped = useRef(false);
  const refreshedAt = useRef(0);
  const openKeyRef = useRef(openKey);
  useEffect(() => {
    openKeyRef.current = openKey;
  }, [openKey]);
  useEffect(() => {
    const onPop = () => {
      popped.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const writeUrl = useCallback(
    (value: { edit: string | null; group: string | null }, history?: "replace") => {
      lastUrl.current = value.edit;
      writtenUrls.current.add(value.edit);
      return setUrl(value, history ? { history } : undefined);
    },
    [setUrl],
  );
  const refresh = useCallback(() => {
    refreshedAt.current = Date.now();
    router.refresh();
  }, [router]);
  const openerRef = useRef<HTMLElement | null>(null);
  const addGroupRef = useRef<HTMLButtonElement>(null);
  const addTechRef = useRef<HTMLButtonElement>(null);

  const closeSheet = useCallback(() => {
    setOpenKey(null);
    setFocusUpload(false);
    void writeUrl({ edit: null, group: null }, "replace");
    const opener = openerRef.current;
    openerRef.current = null;
    requestAnimationFrame(() => {
      if (visible(opener)) return opener.focus();
      if (visible(addTechRef.current)) return addTechRef.current.focus();
      document.querySelector<HTMLElement>('[data-slot="mobile-app-bar-trailing"]')?.focus();
    });
  }, [writeUrl]);

  // An unknown id toasts and closes (TEC-038); `?edit=new` without a group (OD-182) only clears the URL.
  const unknown = edit !== null && !knownKey(edit, groups);
  const unknownIsNew = edit === "new";
  useEffect(() => {
    if (!unknown) return;
    if (!unknownIsNew) goneToast();
    void writeUrl({ edit: null, group: null }, "replace");
  }, [unknown, unknownIsNew, writeUrl]);

  // A new `?edit` value: Back / Forward or a link opens or closes the sheet; a closing Back on a dirty sheet keeps it
  // open and the leave dialog asks (TEC-043); a late refresh's stale URL is put back (TEC-038).
  useEffect(() => {
    const fromHistory = popped.current;
    popped.current = false;
    const change = sheetUrlChange({
      incoming: edit,
      lastWritten: lastUrl.current,
      written: writtenUrls.current,
      popped: fromHistory,
      sinceRefreshMs: Date.now() - refreshedAt.current,
    });
    if (change === "none") return;
    if (change === "restore") {
      void setUrl({ edit: lastUrl.current }, { history: "replace" });
      return;
    }
    lastUrl.current = edit;
    if (edit !== null) {
      if (knownKey(edit, groupsRef.current)) setOpenKey(edit);
      return;
    }
    if (openKeyRef.current === null) return;
    if (selectDirtyTotal(useUnsavedChanges.getState()) === 0) {
      // The URL is external state (Back / Forward): closing follows it, once per URL value.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      closeSheet();
      return;
    }
    void useUnsavedChanges
      .getState()
      .confirmLeave()
      .then((discard) => {
        if (discard) closeSheet();
        else window.history.forward();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per URL value; the rest is read from refs
  }, [edit]);

  const open = useCallback(
    (key: string, opener: HTMLElement, options: { group?: string; focusUpload?: boolean } = {}) => {
      openerRef.current = opener;
      setFocusUpload(Boolean(options.focusUpload));
      setOpenKey(key);
      void writeUrl({ edit: key, group: options.group ?? null });
    },
    [writeUrl],
  );

  // The mobile app bar "+" opens `?edit=new` in place (keyed by this pathname, as Education).
  const pathname = usePathname();
  const setTrailing = useMobileAppBar((s) => s.setTrailing);
  const clearTrailing = useMobileAppBar((s) => s.clearTrailing);
  const hasGroups = groups.length > 0;
  useEffect(() => {
    setTrailing(pathname, {
      // OD-182: no group yet, so no technology can be added (as the desktop Add technology).
      disabled: !hasGroups,
      onClick: (event) => {
        event.preventDefault();
        if (groupsRef.current.length > 0) open("new", event.currentTarget);
      },
    });
  }, [hasGroups, open, pathname, setTrailing]);
  useEffect(() => () => clearTrailing(pathname), [clearTrailing, pathname]);

  // ----- Order saves (TEC-034, TEC-035) -----

  // One queue per list (TEC-034, TEC-035): the group order and each group's tile order. A failed save drops only the
  // saves queued behind it in the same list, which it has reverted; another list's queued moves still save.
  const orderQueues = useRef(new Map<string, SerialSaves>());
  const queue = useCallback((list: string, save: () => Promise<boolean>) => {
    let enqueue = orderQueues.current.get(list);
    if (!enqueue) {
      enqueue = createSerialSaves();
      orderQueues.current.set(list, enqueue);
    }
    pendingSaves.current += 1;
    void enqueue(save).finally(() => {
      pendingSaves.current -= 1;
    });
  }, []);

  const failedOrder = useCallback(
    async (res: Failure, revert: () => void, subject: string) => {
      revert();
      if (conflictLike(res)) await reloadAll();
      if (res.kind === "error" && res.code === "order_mismatch")
        showApiErrorToast(
          { ok: false, kind: "version_conflict", message: res.message },
          { subject },
        );
      else showApiErrorToast(res, { subject });
    },
    [reloadAll],
  );

  const commitGroups = useCallback(
    (next: AdminGroup[], previous: AdminGroup[]) => {
      const ids = next.map((g) => g.id);
      const before = previous.map((g) => g.id);
      queue("groups", async () => {
        const res = await adminFetch<{ groupsVersion: number }>(
          "/api/admin/tech-stack/groups/order",
          { method: "PUT", json: { ids, version: groupsVersion.current } },
        );
        if (res.ok) {
          groupsVersion.current = Math.max(groupsVersion.current, res.data.groupsVersion);
          return true;
        }
        await failedOrder(
          res,
          () => setGroups((current) => inOrder(current, before)),
          "The group order",
        );
        return false;
      });
    },
    [failedOrder, queue],
  );

  const previewGroups = useCallback((next: AdminGroup[]) => {
    groupsRef.current = next;
    setGroups(next);
  }, []);

  const setTechnologies = (
    groupId: string,
    update: (list: AdminTechnology[]) => AdminTechnology[],
  ) =>
    setGroups((current) =>
      current.map((g) => (g.id === groupId ? { ...g, technologies: update(g.technologies) } : g)),
    );

  const commitTiles =
    (groupId: string) => (next: AdminTechnology[], previous: AdminTechnology[]) => {
      const ids = next.map((t) => t.id);
      const before = previous.map((t) => t.id);
      queue(groupId, async () => {
        const res = await adminFetch<{ groupVersion: number }>(
          `/api/admin/tech-stack/groups/${groupId}/order`,
          { method: "PUT", json: { ids, version: groupVersions.current.get(groupId) ?? 1 } },
        );
        if (res.ok) {
          bumpGroup(groupId, res.data.groupVersion);
          return true;
        }
        await failedOrder(
          res,
          () => setTechnologies(groupId, (list) => inOrder(list, before)),
          "The technology order",
        );
        return false;
      });
    };

  const groupReorder = useGroupReorder({
    groups,
    onPreview: previewGroups,
    onCommit: commitGroups,
  });
  const handles = useRef(new Map<string, HTMLButtonElement>());

  /** ⋯ Move up / Move down (TEC-036): one place, saved as a drop. */
  const moveGroup = (id: string, step: -1 | 1) => {
    const list = groupsRef.current;
    const from = list.findIndex((g) => g.id === id);
    const to = from + step;
    if (from === -1 || to < 0 || to >= list.length) return;
    const next = list.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved!);
    previewGroups(next);
    commitGroups(next, list);
    // The handle is not shown below lg: there the actions sheet returns focus to the group's ⋯ (TEC-050).
    requestAnimationFrame(() => {
      const handle = handles.current.get(id);
      if (visible(handle)) handle.focus();
    });
  };

  // ----- Mobile group actions (TEC-050) -----

  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const actionsOpener = useRef<HTMLElement | null>(null);
  const actionsIndex = actionsFor === null ? -1 : groups.findIndex((g) => g.id === actionsFor);
  const actionsGroup = actionsIndex === -1 ? null : groups[actionsIndex]!;

  // ----- Group dialogs (TEC-036) -----

  const [dialog, setDialog] = useState<GroupDialogState | null>(null);
  const dialogOpener = useRef<HTMLElement | null>(null);
  const dialogFocusAfter = useRef<HTMLElement | null>(null);
  const openDialog = (state: GroupDialogState, opener: HTMLElement) => {
    dialogOpener.current = opener;
    dialogFocusAfter.current = null;
    setDialog(state);
  };
  const closeDialog = () => setDialog((d) => (d ? { ...d, open: false } : d));
  const dialogClosed = () => {
    const target = dialogFocusAfter.current ?? dialogOpener.current;
    setDialog(null);
    requestAnimationFrame(() => {
      if (visible(target)) target.focus();
      else if (visible(addGroupRef.current)) addGroupRef.current.focus();
    });
  };
  const dialogGroup =
    dialog && dialog.kind !== "add" ? (groups.find((g) => g.id === dialog.groupId) ?? null) : null;
  const reloadGroup = async () => {
    const fresh = await reloadAll();
    if (!fresh || !dialog || dialog.kind === "add") return null;
    return fresh.groups.find((g) => g.id === dialog.groupId) ?? null;
  };
  const groupGone = async () => {
    toast({ type: "error", title: "This group no longer exists" });
    await reloadAll();
    closeDialog();
  };

  // ----- Display settings (TEC-033) -----

  const enqueueSettings = useSerialSaves();
  const changeSettings = (patch: Partial<DisplaySettings>) => {
    const previous = settingsRef.current;
    const next = { ...previous, ...patch };
    settingsRef.current = next;
    setSettings(next);
    pendingSaves.current += 1;
    void enqueueSettings(async () => {
      const res = await adminFetch<{ settings: DisplaySettings; settingsVersion: number }>(
        "/api/admin/tech-stack/settings",
        { method: "PUT", json: { settings: next, version: settingsVersion.current } },
      );
      if (res.ok) {
        settingsVersion.current = Math.max(settingsVersion.current, res.data.settingsVersion);
        return true;
      }
      settingsRef.current = previous;
      setSettings(previous);
      if (res.kind === "version_conflict") await reloadAll();
      showApiErrorToast(res, { subject: "The display settings" });
      return false;
    }).finally(() => {
      pendingSaves.current -= 1;
    });
  };

  // ----- Render -----

  const banner = missingLogosBanner(groups);
  const technology =
    openKey && openKey !== "new"
      ? (allTechnologies(groups).find((t) => t.id === openKey) ?? null)
      : null;
  const defaultGroupId = preselectedGroup(groups, groupParam) ?? "";

  return (
    <div className="flex flex-col gap-space-6" data-slot="tech-stack-page">
      {/* Below lg the app bar carries the title and "+" (TEC-050): the heading stays for assistive technology. */}
      <div data-slot="tech-stack-header" className="flex items-end gap-space-4 max-lg:sr-only">
        <div className="flex min-w-px flex-1 flex-col gap-space-1">
          <h1 className="text-heading-admin-page text-foreground">Tech stack</h1>
          <p className="text-body-small text-foreground-secondary max-lg:hidden">
            Logos shown in the auto-scrolling Tech Stack strip. Group them so the order makes sense.
          </p>
        </div>
        <div
          data-slot="tech-stack-actions"
          className="flex shrink-0 items-center gap-space-2 max-lg:hidden"
        >
          <Button
            ref={addGroupRef}
            variant="outline"
            leadingIcon="plus-sign"
            data-slot="tech-add-group"
            // Widths pinned to Figma (121 / 152): Chrome sets the Manrope labels about 1px narrower.
            className="w-[121px]"
            onClick={(e) => openDialog({ kind: "add", open: true }, e.currentTarget)}
          >
            Add group
          </Button>
          {hasGroups ? (
            <Button
              ref={addTechRef}
              leadingIcon="plus-sign"
              data-slot="tech-add-technology"
              className="w-[152px]"
              onClick={(e) => open("new", e.currentTarget)}
            >
              Add technology
            </Button>
          ) : (
            // OD-182: no group yet; the button stays focusable so its tooltip and description are reachable.
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  ref={addTechRef}
                  leadingIcon="plus-sign"
                  aria-disabled="true"
                  aria-describedby="tech-add-technology-hint"
                  data-slot="tech-add-technology"
                  className="w-[152px] cursor-not-allowed opacity-50"
                  onClick={(e) => e.preventDefault()}
                >
                  Add technology
                </Button>
              </TooltipTrigger>
              <TooltipContent>Add a group first</TooltipContent>
            </Tooltip>
          )}
          {hasGroups ? null : (
            <span id="tech-add-technology-hint" className="sr-only">
              Add a group first
            </span>
          )}
        </div>
      </div>

      {banner ? (
        <MissingLogosBanner
          title={banner.title}
          description={banner.description}
          onUpload={(opener) => open(banner.first.id, opener, { focusUpload: true })}
        />
      ) : null}

      <p className="sr-only" aria-live="polite" data-slot="tech-stack-live-region">
        {groupReorder.announcement}
      </p>

      <div
        data-slot="tech-stack-columns"
        className="flex flex-col gap-space-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start"
      >
        {hasGroups ? (
          <div data-slot="tech-stack-groups" className="flex min-w-0 flex-col gap-space-5">
            {groups.map((group, index) => (
              <GroupCard
                key={group.id}
                group={group}
                handleDisabled={!groupReorder.reorderable || !online}
                handleHint={groupReorder.moveHint(index)}
                pickedUp={groupReorder.reorder.keyboardId === group.id}
                moving={groupReorder.reorder.movingId === group.id}
                cardRef={groupReorder.reorder.register(group.id)}
                handleRef={(el) => {
                  if (el) handles.current.set(group.id, el);
                  else handles.current.delete(group.id);
                }}
                onHandlePointerDown={(e) => groupReorder.reorder.onHandlePointerDown(group.id, e)}
                onHandleKeyDown={(e) => groupReorder.onHandleKeyDown(group.id, e)}
                canMoveUp={index > 0}
                canMoveDown={index < groups.length - 1}
                onOpenTechnology={(id, opener) => open(id, opener)}
                onAddTechnology={(opener) => open("new", opener, { group: group.id })}
                onRename={(opener) =>
                  openDialog({ kind: "rename", groupId: group.id, open: true }, opener)
                }
                onMove={(step) => moveGroup(group.id, step)}
                onDelete={(opener) =>
                  openDialog({ kind: "delete", groupId: group.id, open: true }, opener)
                }
                onTilesPreview={(next) => setTechnologies(group.id, () => next)}
                onTilesCommit={commitTiles(group.id)}
                tilesDisabled={!online}
                onMobileActions={(opener) => {
                  actionsOpener.current = opener;
                  setActionsFor(group.id);
                }}
              />
            ))}
            {/* OD-183: below lg the header's Add group moves under the groups (the app bar "+" adds a technology). */}
            <Button
              variant="outline"
              leadingIcon="plus-sign"
              data-slot="tech-add-group-mobile"
              className="h-11 w-full lg:hidden"
              onClick={(e) => openDialog({ kind: "add", open: true }, e.currentTarget)}
            >
              Add group
            </Button>
          </div>
        ) : (
          // OD-182: no group yet, the `101:4484` look.
          <div
            data-slot="tech-stack-empty"
            className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
          >
            <div className="mx-auto w-full max-w-[520px]">
              <EmptyState
                icon="code-folder"
                title="No technologies yet"
                description="Add a group such as Frontend, then add the tools you use. They appear in the Tech Stack section of your homepage."
                action={
                  <Button
                    leadingIcon="plus-sign"
                    onClick={(e) => openDialog({ kind: "add", open: true }, e.currentTarget)}
                  >
                    Add group
                  </Button>
                }
              />
            </div>
          </div>
        )}
        <div data-slot="tech-stack-settings">
          <DisplayCard settings={settings} disabled={!online} onChange={changeSettings} />
        </div>
      </div>

      <MobileGroupActions
        group={actionsGroup}
        index={actionsIndex}
        count={groups.length}
        onOpenChange={(next) => {
          if (!next) setActionsFor(null);
        }}
        opener={() => actionsOpener.current}
        onRename={(opener) =>
          actionsGroup &&
          openDialog({ kind: "rename", groupId: actionsGroup.id, open: true }, opener)
        }
        onAddTechnology={(opener) =>
          actionsGroup && open("new", opener, { group: actionsGroup.id })
        }
        onMove={(step) => actionsGroup && moveGroup(actionsGroup.id, step)}
        onDelete={(opener) =>
          actionsGroup &&
          openDialog({ kind: "delete", groupId: actionsGroup.id, open: true }, opener)
        }
      />

      {dialog && (dialog.kind === "add" || (dialog.kind === "rename" && dialogGroup)) ? (
        <GroupDialog
          key={dialog.kind === "add" ? "add" : dialog.groupId}
          group={dialog.kind === "rename" ? dialogGroup : null}
          open={dialog.open}
          version={() =>
            dialog.kind === "rename" ? (groupVersions.current.get(dialog.groupId) ?? 1) : 0
          }
          onAdded={(group, version) => {
            groupsVersion.current = Math.max(groupsVersion.current, version);
            bumpGroup(group.id, group.version);
            setGroups((current) => [...current, group]);
            toast({ type: "success", title: "Group added" });
            closeDialog();
            refresh();
          }}
          onRenamed={(group) => {
            bumpGroup(group.id, group.version);
            setGroups((current) =>
              current.map((g) => (g.id === group.id ? { ...g, name: group.name } : g)),
            );
            toast({ type: "success", title: "Group renamed" });
            closeDialog();
            refresh();
          }}
          onReload={reloadGroup}
          onGone={() => void groupGone()}
          onOpenChange={(next) => {
            if (!next) closeDialog();
          }}
          onClosed={dialogClosed}
        />
      ) : null}
      {dialog && dialog.kind === "delete" && dialogGroup ? (
        <DeleteGroupDialog
          key={dialog.groupId}
          group={dialogGroup}
          open={dialog.open}
          version={() => groupVersions.current.get(dialog.groupId) ?? 1}
          onDeleted={(id, version) => {
            groupsVersion.current = Math.max(groupsVersion.current, version);
            const list = groupsRef.current;
            const at = list.findIndex((g) => g.id === id);
            const after = list[at + 1] ?? list[at - 1];
            dialogFocusAfter.current = after ? (handles.current.get(after.id) ?? null) : null;
            groupVersions.current.delete(id);
            setGroups((current) => current.filter((g) => g.id !== id));
            toast({ type: "success", title: "Group deleted" });
            closeDialog();
            refresh();
          }}
          onReload={reloadGroup}
          onGone={() => void groupGone()}
          onOpenChange={(next) => {
            if (!next) closeDialog();
          }}
          onClosed={dialogClosed}
        />
      ) : null}

      {openKey !== null && (openKey === "new" ? hasGroups : technology) ? (
        <TechnologySheet
          key={openKey}
          technology={technology}
          defaultGroupId={defaultGroupId}
          groups={groups}
          storageConfigured={storage.configured}
          storagePublicBaseUrl={storage.publicBaseUrl}
          focusUpload={focusUpload}
          uploadDeps={uploadDeps}
          onClose={closeSheet}
          onSaved={(saved, versions, created) => {
            for (const [id, version] of Object.entries(versions)) bumpGroup(id, version);
            setGroups((current) => {
              const was = current.find((g) => g.technologies.some((t) => t.id === saved.id));
              const moved = !created && was && was.id !== saved.groupId;
              return current.map((g) => {
                if (created || moved) {
                  const rest = g.technologies.filter((t) => t.id !== saved.id);
                  return g.id === saved.groupId
                    ? { ...g, technologies: [...rest, saved] }
                    : { ...g, technologies: rest };
                }
                return {
                  ...g,
                  technologies: g.technologies.map((t) => (t.id === saved.id ? saved : t)),
                };
              });
            });
            closeSheet();
            refresh();
          }}
          onDeleted={(id, groupId, version) => {
            bumpGroup(groupId, version);
            setTechnologies(groupId, (list) => list.filter((t) => t.id !== id));
            closeSheet();
            refresh();
          }}
          onTechnologyReloaded={(fresh) => {
            const was = groupsRef.current.find((g) =>
              g.technologies.some((t) => t.id === fresh.id),
            );
            // Moved to another group elsewhere: both groups' order versions changed too, so the whole page is
            // read again (the tile lands in its new group card at its stored position).
            if (was?.id !== fresh.groupId) return void reloadAll();
            setGroups((current) =>
              current.map((g) => ({
                ...g,
                technologies: g.technologies.map((t) => (t.id === fresh.id ? fresh : t)),
              })),
            );
          }}
          onReloadAll={async () => {
            await reloadAll();
          }}
        />
      ) : null}
    </div>
  );
}
