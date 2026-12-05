// client: Zustand store tracking dirty admin forms and coordinating the leave-without-saving dialog
"use client";

import { create } from "zustand";

/** `noun` names what the form edits in the leave dialog ("on this role"); default "page". */
type FormEntry = { dirtyCount: number; noun?: string };

type UnsavedChangesState = {
  forms: Record<string, FormEntry>;
  leaveRequest: { dirtyCount: number; noun: string } | null;
  discardVersion: number;
  register: (id: string, entry: FormEntry) => void;
  unregister: (id: string) => void;
  confirmLeave: () => Promise<boolean>;
  resolveLeave: (discard: boolean) => void;
  reset: () => void;
};

let pendingResolve: ((discard: boolean) => void) | null = null;

function clampCount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

/** Selector for the total number of dirty fields across all registered admin forms (ADM-036). */
export function selectDirtyTotal(state: Pick<UnsavedChangesState, "forms">): number {
  let total = 0;
  for (const entry of Object.values(state.forms)) total += entry.dirtyCount;
  return total;
}

/**
 * Tracks dirty forms in the admin shell and mediates in-app navigation via `confirmLeave()` (ADM-036,
 * ADM-037). Forms subscribe to `discardVersion` to reset their local edits when the user chooses Discard.
 */
export const useUnsavedChanges = create<UnsavedChangesState>((set, get) => ({
  forms: {},
  leaveRequest: null,
  discardVersion: 0,
  register: (id, entry) =>
    set((state) => ({
      forms: {
        ...state.forms,
        [id]: { dirtyCount: clampCount(entry.dirtyCount), noun: entry.noun },
      },
    })),
  unregister: (id) =>
    set((state) => {
      if (!(id in state.forms)) return state;
      const rest = { ...state.forms };
      delete rest[id];
      return { forms: rest };
    }),
  confirmLeave: () => {
    const dirtyCount = selectDirtyTotal(get());
    if (dirtyCount === 0) {
      set({ leaveRequest: null });
      return Promise.resolve(true);
    }
    if (pendingResolve) {
      pendingResolve(false);
      pendingResolve = null;
    }
    const dirtyForms = Object.values(get().forms).filter((f) => f.dirtyCount > 0);
    const noun = dirtyForms.length === 1 && dirtyForms[0]!.noun ? dirtyForms[0]!.noun : "page";
    return new Promise<boolean>((resolve) => {
      pendingResolve = resolve;
      set({ leaveRequest: { dirtyCount, noun } });
    });
  },
  resolveLeave: (discard) => {
    const resolve = pendingResolve;
    pendingResolve = null;
    if (discard) {
      set((state) => ({
        forms: {},
        leaveRequest: null,
        discardVersion: state.discardVersion + 1,
      }));
    } else {
      set({ leaveRequest: null });
    }
    resolve?.(discard);
  },
  reset: () => {
    const resolve = pendingResolve;
    pendingResolve = null;
    set({ forms: {}, leaveRequest: null, discardVersion: 0 });
    resolve?.(false);
  },
}));
