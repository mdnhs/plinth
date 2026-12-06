// client: a ref-held save queue for sortable admin lists (EXP-032, PRJ-034)
"use client";

import { useCallback, useRef } from "react";

/**
 * Runs saves one after the other (each must send the version the previous one returned). A save that answers
 * `false` (failed: the caller has reverted or reloaded the list) drops every save queued behind it, so a later
 * save cannot persist a move the list no longer shows. Saves queued after the failure ran (from the list as it now
 * is) go ahead. A save that throws counts as failed.
 */
export function useSerialSaves() {
  const tail = useRef<Promise<void>>(Promise.resolve());
  const generation = useRef(0);
  return useCallback((save: () => Promise<boolean>) => {
    const queuedIn = generation.current;
    tail.current = tail.current.then(async () => {
      if (queuedIn !== generation.current) return;
      let ok = false;
      try {
        ok = await save();
      } finally {
        if (!ok) generation.current += 1;
      }
    });
    // The queue itself never rejects (a thrown save would block every later one).
    tail.current = tail.current.catch(() => {});
    return tail.current;
  }, []);
}
