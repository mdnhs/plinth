// client: a ref-held save queue for sortable admin lists (EXP-032, PRJ-034)
"use client";

import { useState } from "react";

/** Queues a save; resolves when it (or its drop) is done. */
export type SerialSaves = (save: () => Promise<boolean>) => Promise<void>;

/**
 * Runs saves one after the other (each must send the version the previous one returned). A save that answers
 * `false` (failed: the caller has reverted or reloaded the list) drops every save queued behind it, so a later
 * save cannot persist a move the list no longer shows. Saves queued after the failure ran (from the list as it now
 * is) go ahead. A save that throws counts as failed. Plain factory: one queue per list (e.g. keyed by list id).
 */
export function createSerialSaves(): SerialSaves {
  let tail: Promise<void> = Promise.resolve();
  let generation = 0;
  return (save) => {
    const queuedIn = generation;
    tail = tail.then(async () => {
      if (queuedIn !== generation) return;
      let ok = false;
      try {
        ok = await save();
      } finally {
        if (!ok) generation += 1;
      }
    });
    // The queue itself never rejects (a thrown save would block every later one).
    tail = tail.catch(() => {});
    return tail;
  };
}

/** `createSerialSaves` held for the component's lifetime (one list). */
export function useSerialSaves(): SerialSaves {
  const [queue] = useState(createSerialSaves);
  return queue;
}
