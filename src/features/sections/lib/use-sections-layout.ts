// client: manages section visibility, drag/keyboard reorder, 500ms coalesced autosave and rollback
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { adminFetch } from "@/features/admin-shell/client";
import { toast } from "@/shared/ui/toast";
import type { HomepageLayout, SectionConfig, SectionType } from "../schemas/sections";
import { moveSection, SECTION_META } from "./section-meta";

export type SectionsSaveState = "saved" | "saving" | "error";

const COALESCE_MS = 500;

export function useSectionsLayout(initialLayout: HomepageLayout) {
  const [sections, setSections] = useState<SectionConfig[]>(initialLayout.sections);
  const [saveState, setSaveState] = useState<SectionsSaveState>("saved");
  const [updatedAt, setUpdatedAt] = useState<Date | string | null>(initialLayout.updatedAt);
  const [keyboardMovingType, setKeyboardMovingType] = useState<SectionType | null>(null);
  const [pointerDraggingType, setPointerDraggingType] = useState<SectionType | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const sectionsRef = useRef<SectionConfig[]>(initialLayout.sections);
  const lastSavedRef = useRef<SectionConfig[]>(initialLayout.sections);
  const versionRef = useRef<number>(initialLayout.version);
  const beforeKeyboardMoveRef = useRef<SectionConfig[] | null>(null);
  const beforePointerMoveRef = useRef<SectionConfig[] | null>(null);
  const timerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const pendingFollowUpRef = useRef<SectionConfig[] | null>(null);
  const rowRefs = useRef<Partial<Record<SectionType, HTMLLIElement | null>>>({});

  useEffect(() => {
    sectionsRef.current = sections;
  }, [sections]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const reloadLatest = useCallback(async () => {
    const fresh = await adminFetch<HomepageLayout>("/api/admin/sections");
    if (fresh.ok) {
      versionRef.current = fresh.data.version;
      lastSavedRef.current = fresh.data.sections;
      sectionsRef.current = fresh.data.sections;
      setSections(fresh.data.sections);
      setUpdatedAt(fresh.data.updatedAt);
      setSaveState("saved");
    }
  }, []);

  const commitNow = useCallback(
    async function saveLayout(target: SectionConfig[]) {
      if (inFlightRef.current) {
        pendingFollowUpRef.current = target;
        return;
      }
      inFlightRef.current = true;
      setSaveState("saving");

      const res = await adminFetch<HomepageLayout>("/api/admin/sections", {
        method: "PUT",
        json: { sections: target, version: versionRef.current },
      });

      inFlightRef.current = false;

      if (res.ok) {
        versionRef.current = res.data.version;
        lastSavedRef.current = res.data.sections;
        setUpdatedAt(res.data.updatedAt);
        const queued = pendingFollowUpRef.current;
        pendingFollowUpRef.current = null;
        if (queued) {
          void saveLayout(queued);
        } else {
          setSaveState("saved");
        }
        return;
      }

      pendingFollowUpRef.current = null;

      if (res.kind === "unauthorized") return;

      if (res.kind === "version_conflict") {
        await reloadLatest();
        toast({
          type: "error",
          title: "Layout changed elsewhere",
          description: "Reloaded the latest homepage order before saving.",
        });
        return;
      }

      // Network, validation, or 500 error: revert UI to the last saved layout and offer Retry.
      const reverted = lastSavedRef.current;
      sectionsRef.current = reverted;
      setSections(reverted);
      setSaveState("error");
      toast({
        type: "error",
        title: "Couldn't save changes",
        description: "Restored the last saved homepage layout.",
        action: {
          label: "Retry",
          onClick: () => {
            sectionsRef.current = target;
            setSections(target);
            void saveLayout(target);
          },
        },
      });
    },
    [reloadLatest],
  );

  const scheduleSave = useCallback(
    (nextSections: SectionConfig[]) => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      setSaveState("saving");
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void commitNow(nextSections);
      }, COALESCE_MS);
    },
    [commitNow],
  );

  const toggleVisible = useCallback(
    (type: SectionType, visible: boolean) => {
      const next = sectionsRef.current.map((item) =>
        item.type === type ? { ...item, visible } : item,
      );
      sectionsRef.current = next;
      setSections(next);
      scheduleSave(next);
    },
    [scheduleSave],
  );

  const handleReorderKeyDown = useCallback(
    (type: SectionType, event: KeyboardEvent<HTMLButtonElement>) => {
      const meta = SECTION_META[type];
      const current = sectionsRef.current;
      const index = current.findIndex((item) => item.type === type);
      if (index === -1) return;

      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        if (keyboardMovingType === null) {
          beforeKeyboardMoveRef.current = current;
          setKeyboardMovingType(type);
          setLiveAnnouncement(
            `Picked up ${meta.label}, position ${index + 1} of ${current.length}. Use up or down arrows to move, Space to drop, Escape to cancel.`,
          );
          return;
        }
        if (keyboardMovingType === type) {
          beforeKeyboardMoveRef.current = null;
          setKeyboardMovingType(null);
          setLiveAnnouncement(`Dropped ${meta.label} at position ${index + 1} of ${current.length}.`);
          scheduleSave(current);
        }
        return;
      }

      if (keyboardMovingType !== type) return;

      if (event.key === "Escape") {
        event.preventDefault();
        const original = beforeKeyboardMoveRef.current;
        beforeKeyboardMoveRef.current = null;
        setKeyboardMovingType(null);
        if (original) {
          sectionsRef.current = original;
          setSections(original);
        }
        setLiveAnnouncement(`Reordering ${meta.label} cancelled.`);
        return;
      }

      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        const delta = event.key === "ArrowUp" ? -1 : 1;
        const nextIndex = index + delta;
        if (nextIndex < 0 || nextIndex >= current.length) return;
        const reordered = moveSection(current, index, nextIndex);
        sectionsRef.current = reordered;
        setSections(reordered);
        setLiveAnnouncement(`${meta.label}, position ${nextIndex + 1} of ${reordered.length}.`);
      }
    },
    [keyboardMovingType, scheduleSave],
  );

  const startPointerDrag = useCallback(
    (type: SectionType, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      event.preventDefault();

      const startSnapshot = sectionsRef.current;
      beforePointerMoveRef.current = startSnapshot;
      setPointerDraggingType(type);
      setKeyboardMovingType(null);

      const handleMove = (moveEvent: PointerEvent) => {
        const list = sectionsRef.current;
        const fromIndex = list.findIndex((item) => item.type === type);
        if (fromIndex === -1) return;

        let targetIndex = fromIndex;
        for (let idx = 0; idx < list.length; idx++) {
          const item = list[idx]!;
          if (item.type === type) continue;
          const rowEl = rowRefs.current[item.type];
          if (!rowEl) continue;
          const rect = rowEl.getBoundingClientRect();
          const midY = rect.top + rect.height / 2;
          if (idx < fromIndex && moveEvent.clientY < midY) {
            targetIndex = idx;
            break;
          }
          if (idx > fromIndex && moveEvent.clientY > midY) {
            targetIndex = idx;
          }
        }

        if (targetIndex !== fromIndex) {
          const reordered = moveSection(list, fromIndex, targetIndex);
          sectionsRef.current = reordered;
          setSections(reordered);
        }
      };

      const finish = () => {
        window.removeEventListener("pointermove", handleMove);
        window.removeEventListener("pointerup", finish);
        window.removeEventListener("pointercancel", finish);
        setPointerDraggingType(null);

        const initial = beforePointerMoveRef.current;
        beforePointerMoveRef.current = null;
        const finalOrder = sectionsRef.current;
        const changed =
          initial &&
          initial.some((item, index) => finalOrder[index]?.type !== item.type);
        if (changed) {
          const newPos = finalOrder.findIndex((item) => item.type === type) + 1;
          setLiveAnnouncement(
            `Moved ${SECTION_META[type].label} to position ${newPos} of ${finalOrder.length}.`,
          );
          scheduleSave(finalOrder);
        }
      };

      window.addEventListener("pointermove", handleMove);
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", finish);
    },
    [scheduleSave],
  );

  const registerRowRef = useCallback(
    (type: SectionType) => (el: HTMLLIElement | null) => {
      rowRefs.current[type] = el;
    },
    [],
  );

  const movingType = pointerDraggingType ?? keyboardMovingType;

  return {
    sections,
    saveState,
    updatedAt,
    movingType,
    keyboardMovingType,
    pointerDraggingType,
    liveAnnouncement,
    toggleVisible,
    handleReorderKeyDown,
    startPointerDrag,
    registerRowRef,
  };
}

