// client: list state, the ?edit= sheet URL state (nuqs), drag/keyboard reorder and the side-sheet editor of /admin/education
"use client";

import { useRouter } from "next/navigation";
import { parseAsString, useQueryState } from "nuqs";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  adminFetch,
  selectDirtyTotal,
  showApiErrorToast,
  useUnsavedChanges,
} from "@/features/admin-shell/client";
import type { UploadDeps } from "@/features/content-editor/client";
import { useReorderList } from "@/shared/lib/use-reorder-list";
import { useSerialSaves } from "@/shared/lib/use-serial-saves";
import { entryLabel } from "../../lib/admin";
import type { AdminEducation, AdminEducationList } from "../../schemas/education";
import { EducationList } from "./education-list";
import { EducationRow } from "./education-row";
import { EducationSheet, goneToast } from "./education-sheet";

const editParser = parseAsString.withOptions({ history: "push" });

export type EducationAdminProps = {
  initial: AdminEducationList;
  /** Upload dependencies (tests). */
  uploadDeps?: UploadDeps;
};

/**
 * `/admin/education` (EDU-030..EDU-038): the list with drag and keyboard reorder (each drop saved through
 * `useSerialSaves`), and the side-sheet editor whose open state is `?edit=<id>` / `?edit=new` (pushed on open, so
 * Back closes it and a reload or link reopens it). A dirty sheet asks the leave dialog before Back closes it.
 */
export function EducationAdmin({ initial, uploadDeps }: EducationAdminProps) {
  const router = useRouter();
  const [edit, setEdit] = useQueryState("edit", editParser);
  const [items, setItems] = useState(initial.items);
  const [storage, setStorage] = useState({
    configured: initial.storageConfigured,
    publicBaseUrl: initial.storagePublicBaseUrl,
  });
  // The order version the next save sends: a ref, because saves are queued and each sends the version the one
  // before it returned (two quick moves must not answer 409 against each other).
  const orderVersion = useRef(initial.orderVersion);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setItems(initial.items);
    setStorage({
      configured: initial.storageConfigured,
      publicBaseUrl: initial.storagePublicBaseUrl,
    });
  }
  useEffect(() => {
    orderVersion.current = initial.orderVersion;
  }, [initial]);

  const knownKey = (key: string | null, list: readonly AdminEducation[]) =>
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
  const [edgeNote, setEdgeNote] = useState("");

  const reloadList = useCallback(async () => {
    const fresh = await adminFetch<AdminEducationList>("/api/admin/education");
    if (fresh.ok) {
      setItems(fresh.data.items);
      orderVersion.current = fresh.data.orderVersion;
    }
  }, []);

  /** Closes the sheet: focus goes back to the button that opened it, or Add education when it is gone (EDU-033). */
  const closeSheet = useCallback(() => {
    setOpenKey(null);
    void setEdit(null, { history: "replace" });
    const opener = openerRef.current;
    openerRef.current = null;
    requestAnimationFrame(() => {
      if (opener?.isConnected) opener.focus();
      else addRef.current?.focus();
    });
  }, [setEdit]);

  // An unknown id toasts and closes (EDU-033).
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

  const open = (key: string, opener: HTMLElement) => {
    openerRef.current = opener;
    setOpenKey(key);
    void setEdit(key);
  };

  const saveOrder = useCallback(
    async (next: AdminEducation[], previous: AdminEducation[]) => {
      const res = await adminFetch<{ orderVersion: number }>("/api/admin/education/order", {
        method: "PUT",
        json: { ids: next.map((i) => i.id), version: orderVersion.current },
      });
      if (res.ok) {
        orderVersion.current = res.data.orderVersion;
        return true;
      }
      if (res.kind === "version_conflict") {
        // Back to the saved order first, so a failed reload never leaves an order that was not saved.
        setItems(previous);
        await reloadList();
        showApiErrorToast(res, { subject: "The list order" });
        return false;
      }
      setItems(previous);
      showApiErrorToast(res, { subject: "The list order" });
      return false;
    },
    [reloadList],
  );

  /** Order saves run one after the other (EDU-031); a failed one drops the saves queued behind it. */
  const enqueueSave = useSerialSaves();
  const commit = useCallback(
    (next: AdminEducation[], previous: AdminEducation[]) =>
      void enqueueSave(() => saveOrder(next, previous)),
    [enqueueSave, saveOrder],
  );

  const reorderable = items.length > 1;
  const reorder = useReorderList({
    items,
    getId: (item) => item.id,
    getLabel: entryLabel,
    onPreview: (next) => {
      setEdgeNote("");
      setItems(next);
    },
    onCommit: commit,
    disabled: !reorderable,
  });

  /** At a list end the impossible move is refused and said in the live region (OD-151, OD-164). */
  const onHandleKeyDown = (id: string, event: KeyboardEvent<HTMLElement>) => {
    const index = items.findIndex((i) => i.id === id);
    if (reorder.keyboardId === id) {
      const up = event.key === "ArrowUp" || event.key === "ArrowLeft";
      const down = event.key === "ArrowDown" || event.key === "ArrowRight";
      if ((up && index === 0) || (down && index === items.length - 1)) {
        event.preventDefault();
        const note = `${entryLabel(items[index]!)} is already ${up ? "first" : "last"}, position ${index + 1} of ${items.length}.`;
        // The same refusal twice must be read twice: a live region only speaks when its text changes, so a
        // zero-width space is toggled at the end.
        setEdgeNote((prev) => (prev === note ? `${note}\u200b` : note));
        return;
      }
    }
    setEdgeNote("");
    reorder.onHandleKeyDown(id, event);
  };

  const entry = openKey && openKey !== "new" ? (items.find((i) => i.id === openKey) ?? null) : null;

  return (
    <>
      <EducationList
        empty={items.length === 0}
        announcement={edgeNote || reorder.announcement}
        addRef={addRef}
        onAdd={(opener) => open("new", opener)}
      >
        {items.map((item, index) => (
          <EducationRow
            key={item.id}
            entry={item}
            reorderDisabled={!reorderable}
            moveHint={
              !reorderable
                ? null
                : index === 0
                  ? "Can move down only"
                  : index === items.length - 1
                    ? "Can move up only"
                    : null
            }
            moving={reorder.movingId === item.id}
            pickedUp={reorder.keyboardId === item.id}
            rowRef={reorder.register(item.id)}
            onHandlePointerDown={(e) => reorder.onHandlePointerDown(item.id, e)}
            onHandleKeyDown={(e) => onHandleKeyDown(item.id, e)}
            onEdit={(opener) => open(item.id, opener)}
          />
        ))}
      </EducationList>
      {openKey !== null && (openKey === "new" || entry) ? (
        <EducationSheet
          key={openKey}
          entry={entry}
          storageConfigured={storage.configured}
          storagePublicBaseUrl={storage.publicBaseUrl}
          uploadDeps={uploadDeps}
          onClose={closeSheet}
          onSaved={(saved, created) => {
            if (created) {
              orderVersion.current = created.orderVersion;
              setItems((prev) => [saved, ...prev.filter((i) => i.id !== saved.id)]);
            } else {
              setItems((prev) => prev.map((i) => (i.id === saved.id ? saved : i)));
            }
            closeSheet();
            router.refresh();
          }}
          onDeleted={(id, version) => {
            orderVersion.current = version;
            setItems((prev) => prev.filter((i) => i.id !== id));
            closeSheet();
            router.refresh();
          }}
          onEntryReloaded={(fresh) =>
            setItems((prev) => prev.map((i) => (i.id === fresh.id ? fresh : i)))
          }
          onReloadList={reloadList}
        />
      ) : null}
    </>
  );
}
