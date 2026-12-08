// client: list state, the ?edit= sheet URL state (nuqs), drag/keyboard reorder, the app bar + and the editor sheet of /admin/testimonials
"use client";

import { usePathname, useRouter } from "next/navigation";
import { parseAsString, useQueryState } from "nuqs";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  adminFetch,
  selectDirtyTotal,
  showApiErrorToast,
  useMobileAppBar,
  useUnsavedChanges,
} from "@/features/admin-shell/client";
import type { UploadDeps } from "@/features/content-editor/client";
import { useSerialSaves } from "@/shared/lib/use-serial-saves";
import { avatarTint } from "../../lib/format";
import type { AdminTestimonial, AdminTestimonials } from "../../schemas/testimonials";
import { MobileTestimonialsList } from "./mobile-testimonials";
import { TestimonialList } from "./testimonial-list";
import { TestimonialRow } from "./testimonial-row";
import { TestimonialSheet, goneToast } from "./testimonial-sheet";
import { useTestimonialsReorder } from "./use-testimonials-reorder";

/**
 * The order of `previous` applied to the current rows (TST-031): a failed order save puts the rows back where they
 * were, but keeps the current row data, and a testimonial created meanwhile stays first (OD-164) instead of being
 * dropped with the stale snapshot.
 */
function revertOrder(
  current: AdminTestimonial[],
  previous: AdminTestimonial[],
): AdminTestimonial[] {
  const byId = new Map(current.map((i) => [i.id, i]));
  const before = new Set(previous.map((i) => i.id));
  const added = current.filter((i) => !before.has(i.id));
  const kept = previous.flatMap((i) => {
    const row = byId.get(i.id);
    return row ? [row] : [];
  });
  return [...added, ...kept];
}

const sameOrder = (a: readonly { id: string }[], b: readonly string[]) =>
  a.length === b.length && a.every((item, i) => item.id === b[i]);

/** Focusable and shown (not inside a `display: none` layout). */
const visible = (el: HTMLElement | null | undefined): el is HTMLElement =>
  Boolean(el?.isConnected && (el.checkVisibility?.() ?? true));

const editParser = parseAsString.withOptions({ history: "push" });

export type TestimonialsAdminProps = {
  /** The admin read (rows, order version and storage state, TST-012). */
  initial: AdminTestimonials;
  /** Upload dependencies (tests). */
  uploadDeps?: UploadDeps;
};

/**
 * `/admin/testimonials` (TST-030..TST-038): the list with drag and keyboard reorder (each drop saved through
 * `useSerialSaves`, keeping the highest order version seen), and the side-sheet editor whose open state is
 * `?edit=<id>` / `?edit=new` (pushed on open, so Back closes it and a reload or link reopens it). A dirty sheet asks
 * the leave dialog before Back closes it. The mobile app bar "+" opens `?edit=new` in place (a `useMobileAppBar`
 * override keyed by this pathname). One list state, two layouts switched by CSS (as Education): the desktop rows from
 * lg up and the mobile cards below it (TST-050); the hidden one is `display: none`, so it is out of reach of
 * assistive technology.
 */
export function TestimonialsAdmin({ initial, uploadDeps }: TestimonialsAdminProps) {
  const router = useRouter();
  const [edit, setEdit] = useQueryState("edit", editParser);
  const [items, setItems] = useState(initial.items);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  const [storage, setStorage] = useState({
    configured: initial.storageConfigured,
    publicBaseUrl: initial.storagePublicBaseUrl,
  });
  // The order version the next save sends: a ref, because saves are queued and each sends the version the one
  // before it returned (two quick moves must not answer 409 against each other).
  const orderVersion = useRef(initial.orderVersion);
  // The order the server last confirmed (ids), and the order saves queued or running: a server read that lands later
  // (`router.refresh()` after a save or delete) must not undo a newer local order (TST-031).
  const savedOrder = useRef(initial.items.map((i) => i.id));
  const pendingOrderSaves = useRef(0);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setStorage({
      configured: initial.storageConfigured,
      publicBaseUrl: initial.storagePublicBaseUrl,
    });
  }
  useEffect(() => {
    // Taken only when it is not older than the local order and nothing local is unsaved or on its way.
    const localSettled =
      pendingOrderSaves.current === 0 && sameOrder(itemsRef.current, savedOrder.current);
    if (!localSettled || initial.orderVersion < orderVersion.current) return;
    orderVersion.current = initial.orderVersion;
    savedOrder.current = initial.items.map((i) => i.id);
    setItems(initial.items);
  }, [initial]);

  const knownKey = (key: string | null, list: readonly AdminTestimonial[]) =>
    key !== null && (key === "new" || list.some((i) => i.id === key));
  // The sheet shown. It follows `?edit=` (a reload or link opens it; Back closes it), except that Back on a dirty
  // sheet keeps it open until the leave dialog is answered (the effect below).
  const [openKey, setOpenKey] = useState<string | null>(() =>
    knownKey(edit, initial.items) ? edit : null,
  );
  const [seenEdit, setSeenEdit] = useState(edit);
  if (seenEdit !== edit) {
    setSeenEdit(edit);
    if (edit !== null) {
      if (knownKey(edit, items)) setOpenKey(edit);
    } else if (openKey !== null && selectDirtyTotal(useUnsavedChanges.getState()) === 0) {
      setOpenKey(null);
    }
  }
  const openerRef = useRef<HTMLElement | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);

  const reloadList = useCallback(async () => {
    const fresh = await adminFetch<AdminTestimonials>("/api/admin/testimonials");
    if (fresh.ok) {
      setItems(fresh.data.items);
      itemsRef.current = fresh.data.items;
      savedOrder.current = fresh.data.items.map((i) => i.id);
      orderVersion.current = fresh.data.orderVersion;
    }
  }, []);

  /**
   * Closes the sheet: focus goes back to the control that opened it, or to the visible Add testimonial (the desktop
   * button, or the mobile app bar "+") when it is gone or was hidden (TST-033, TST-050).
   */
  const returnFocus = useCallback(() => {
    const opener = openerRef.current;
    openerRef.current = null;
    requestAnimationFrame(() => {
      if (visible(opener)) return opener.focus();
      if (visible(addRef.current)) return addRef.current.focus();
      document.querySelector<HTMLElement>('[data-slot="mobile-app-bar-trailing"]')?.focus();
    });
  }, []);

  const closeSheet = useCallback(() => {
    setOpenKey(null);
    void setEdit(null, { history: "replace" });
    returnFocus();
  }, [setEdit, returnFocus]);

  // Back on a clean open sheet closes it during render (above); focus still goes back to the opener (TST-033).
  useEffect(() => {
    if (openKey === null && openerRef.current) returnFocus();
  }, [openKey, returnFocus]);

  // An unknown id toasts and closes (TST-033).
  const unknown = edit !== null && !knownKey(edit, items);
  useEffect(() => {
    if (!unknown) return;
    goneToast();
    void setEdit(null, { history: "replace" });
  }, [unknown, setEdit]);

  // Back on a dirty sheet: the sheet stays open and the leave dialog asks. Keep editing steps forward again to the
  // sheet's own history entry (nothing new is pushed); Discard changes closes it, so one more Back leaves the page.
  const heldOpen = edit === null && openKey !== null;
  useEffect(() => {
    if (!heldOpen) return;
    void useUnsavedChanges
      .getState()
      .confirmLeave()
      .then((discard) => {
        if (discard) closeSheet();
        else window.history.forward();
      });
  }, [heldOpen, closeSheet]);

  const open = useCallback(
    (key: string, opener: HTMLElement) => {
      openerRef.current = opener;
      setOpenKey(key);
      void setEdit(key);
    },
    [setEdit],
  );

  // The mobile app bar "+" (TST-050): the route gives the link (`/admin/testimonials?edit=new`); here it opens the sheet
  // in place (no server round trip), with focus returning to "+" on close. Keyed by this pathname (EXP-052).
  const pathname = usePathname();
  const setTrailing = useMobileAppBar((s) => s.setTrailing);
  const clearTrailing = useMobileAppBar((s) => s.clearTrailing);
  useEffect(() => {
    setTrailing(pathname, {
      onClick: (event) => {
        event.preventDefault();
        open("new", event.currentTarget);
      },
    });
  }, [open, pathname, setTrailing]);
  useEffect(() => () => clearTrailing(pathname), [clearTrailing, pathname]);

  const saveOrder = useCallback(
    async (next: AdminTestimonial[], previous: AdminTestimonial[]) => {
      const res = await adminFetch<{ orderVersion: number }>("/api/admin/testimonials/order", {
        method: "PUT",
        json: { ids: next.map((i) => i.id), version: orderVersion.current },
      });
      if (res.ok) {
        // The highest order version seen (TST-031): a late answer never lowers it.
        orderVersion.current = Math.max(orderVersion.current, res.data.orderVersion);
        savedOrder.current = next.map((i) => i.id);
        return true;
      }
      // A stale order version, or an id set another tab changed by a create or delete (`order_mismatch`): both
      // mean the list is out of date, so reload it (as Tech stack); otherwise every later reorder fails too.
      const mismatch = res.kind === "error" && res.code === "order_mismatch";
      if (res.kind === "version_conflict" || mismatch) {
        // Back to the saved order first, so a failed reload never leaves an order that was not saved.
        setItems((current) => revertOrder(current, previous));
        await reloadList();
        showApiErrorToast(
          mismatch ? { ok: false, kind: "version_conflict", message: res.message } : res,
          { subject: "The list order" },
        );
        return false;
      }
      setItems((current) => revertOrder(current, previous));
      showApiErrorToast(res, { subject: "The list order" });
      return false;
    },
    [reloadList],
  );

  /** Order saves run one after the other (TST-031); a failed one drops the saves queued behind it. */
  const enqueueSave = useSerialSaves();
  const commit = useCallback(
    (next: AdminTestimonial[], previous: AdminTestimonial[]) => {
      pendingOrderSaves.current += 1;
      void enqueueSave(() => saveOrder(next, previous)).finally(() => {
        pendingOrderSaves.current -= 1;
      });
    },
    [enqueueSave, saveOrder],
  );
  const preview = useCallback((next: AdminTestimonial[]) => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  // The desktop rows' reorder; the mobile cards run their own (each measures its own elements).
  const { reorder, reorderable, announcement, onHandleKeyDown, moveHint } = useTestimonialsReorder({
    items,
    onPreview: preview,
    onCommit: commit,
  });

  const entry = openKey && openKey !== "new" ? (items.find((i) => i.id === openKey) ?? null) : null;

  return (
    <>
      <div className="lg:hidden">
        <MobileTestimonialsList
          items={items}
          onPreview={preview}
          onCommit={commit}
          onEdit={(id, opener) => open(id, opener)}
          onAdd={(opener) => open("new", opener)}
        />
      </div>
      <div className="hidden lg:block">
        <TestimonialList
          empty={items.length === 0}
          announcement={announcement}
          addRef={addRef}
          onAdd={(opener) => open("new", opener)}
        >
          {items.map((item, index) => (
            <TestimonialRow
              key={item.id}
              item={item}
              index={index}
              onOpen={(opener) => open(item.id, opener)}
              reorder={{
                disabled: !reorderable,
                moveHint: moveHint(index),
                moving: reorder.movingId === item.id,
                pickedUp: reorder.keyboardId === item.id,
                bindRow: reorder.register(item.id),
                onHandlePointerDown: (e) => reorder.onHandlePointerDown(item.id, e),
                onHandleKeyDown: (e) => onHandleKeyDown(item.id, e),
              }}
            />
          ))}
        </TestimonialList>
      </div>
      {openKey !== null && (openKey === "new" || entry) ? (
        <TestimonialSheet
          key={openKey}
          entry={entry}
          tint={avatarTint(entry ? items.indexOf(entry) : 0)}
          storageConfigured={storage.configured}
          storagePublicBaseUrl={storage.publicBaseUrl}
          uploadDeps={uploadDeps}
          onClose={closeSheet}
          onSaved={(saved, created) => {
            if (created) {
              orderVersion.current = Math.max(orderVersion.current, created.orderVersion);
              savedOrder.current = [
                saved.id,
                ...savedOrder.current.filter((id) => id !== saved.id),
              ];
              setItems((prev) => [saved, ...prev.filter((i) => i.id !== saved.id)]);
            } else {
              setItems((prev) => prev.map((i) => (i.id === saved.id ? saved : i)));
            }
            closeSheet();
            router.refresh();
          }}
          onDeleted={(id, version) => {
            orderVersion.current = Math.max(orderVersion.current, version);
            savedOrder.current = savedOrder.current.filter((saved) => saved !== id);
            setItems((prev) => prev.filter((i) => i.id !== id));
            closeSheet();
            router.refresh();
          }}
          onEntryReloaded={(fresh) =>
            setItems((prev) => prev.map((i) => (i.id === fresh.id ? fresh : i)))
          }
          onReloadList={reloadList}
          onGone={() => {
            goneToast();
            closeSheet();
            void reloadList();
          }}
        />
      ) : null}
    </>
  );
}
