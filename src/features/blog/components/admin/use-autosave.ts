// client: debounce timers, a serial save queue and connectivity state for the writing editor's autosave (BLG-041)
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSerialSaves } from "@/shared/lib/use-serial-saves";

/**
 * What one save answered: saved, 409 (stop until Reload), 413 (stop: too large), invalid (a field to fix: the next
 * change saves again) or another failure (Retry).
 */
export type SaveOutcome = "ok" | "conflict" | "too_large" | "invalid" | "error";

export type AutosaveStatus =
  "idle" | "dirty" | "saving" | "saved" | "error" | "conflict" | "too_large" | "offline";

export type Autosave = {
  status: AutosaveStatus;
  /** A change is not saved yet (pending, failed or stopped): the leave dialog asks first. */
  pending: boolean;
  /** When the last save succeeded. */
  savedAt: Date | null;
  /** Marks the editor changed and restarts the debounce. */
  change: () => void;
  /** Saves now (Publish, Preview, a settings field's blur); true once everything is saved. */
  flush: () => Promise<boolean>;
  /** The error line's Retry, and Try again after a 413 (one save, never a loop). */
  retry: () => Promise<boolean>;
  /** After Reload: the editor holds the server's state, nothing is pending and autosave runs again. */
  reset: () => void;
  /** Why a flush could not save everything, for the owner (null when nothing blocks it). */
  blockReason: () => "conflict" | "too_large" | "invalid" | "error" | "offline" | null;
  /** The change counter now (taken when an action snapshots what it sends). */
  revision: () => number;
  /**
   * An action (publish, schedule, a ⋯ action) answered for the state of `revision`: that state is saved. Changes made
   * while it was in flight stay pending and the debounce is re-armed for them.
   */
  settled: (revision: number) => void;
};

/**
 * Autosave of the writing editor (BLG-041, OD-190): `delay` ms after the last change, one save in flight at a time
 * (`useSerialSaves`; `save` reads the latest version itself, so each save carries the version the previous one
 * returned), paused while offline (resumes when the connection returns), stopped by a 409 or a 413 (no retry loop;
 * the text stays in the editor) and waiting for Retry after any other failure.
 */
export function useAutosave({
  save,
  delay = 2000,
  online,
}: {
  save: () => Promise<SaveOutcome>;
  delay?: number;
  online: boolean;
}): Autosave {
  const [status, setStatus] = useState<AutosaveStatus>("idle");
  const [pending, setPending] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const changeSeq = useRef(0);
  const savedSeq = useRef(0);
  const stopped = useRef<"conflict" | "too_large" | null>(null);
  const failed = useRef(false);
  /** The last save was refused for a field: Publish and Preview stop there. */
  const invalid = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(save);
  const onlineRef = useRef(online);
  const enqueue = useSerialSaves();

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  /** One queued save; resolves true when nothing is left unsaved after it. */
  const run = useCallback(
    () =>
      new Promise<boolean>((resolve) => {
        void enqueue(async () => {
          if (stopped.current || !onlineRef.current) {
            if (!stopped.current && changeSeq.current !== savedSeq.current) setStatus("offline");
            resolve(false);
            return true;
          }
          const seq = changeSeq.current;
          if (seq === savedSeq.current) {
            resolve(true);
            return true;
          }
          setStatus("saving");
          let outcome: SaveOutcome;
          try {
            outcome = await saveRef.current();
          } catch {
            outcome = "error";
          }
          if (outcome === "ok") {
            failed.current = false;
            invalid.current = false;
            savedSeq.current = Math.max(savedSeq.current, seq);
            const clean = changeSeq.current === savedSeq.current;
            setSavedAt(new Date());
            setPending(!clean);
            setStatus(clean ? "saved" : "dirty");
            resolve(clean);
            return true;
          }
          invalid.current = outcome === "invalid";
          if (outcome === "invalid") {
            // The field errors show; the owner's next change saves again.
            setStatus("dirty");
            resolve(false);
            return true;
          }
          if (outcome === "conflict" || outcome === "too_large") stopped.current = outcome;
          else failed.current = true;
          setStatus(outcome);
          resolve(false);
          return true;
        });
      }),
    [enqueue],
  );

  const change = useCallback(() => {
    changeSeq.current += 1;
    setPending(true);
    if (stopped.current) return;
    clearTimer();
    if (!onlineRef.current) {
      setStatus("offline");
      return;
    }
    // A failed save waits for Retry; typing after it does not hammer the server.
    if (failed.current) return;
    setStatus("dirty");
    timer.current = setTimeout(() => {
      timer.current = null;
      void run();
    }, delay);
  }, [delay, run]);

  const flush = useCallback(async () => {
    clearTimer();
    // Typing during a save leaves new changes: save again (bounded) until the editor is clean.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (changeSeq.current === savedSeq.current && !stopped.current) return true;
      const clean = await run();
      if (clean) return true;
      if (stopped.current || failed.current || !onlineRef.current) return false;
      if (invalid.current) return false;
    }
    return changeSeq.current === savedSeq.current;
  }, [run]);

  const retry = useCallback(() => {
    failed.current = false;
    // "Try again" after a 413: one save of the (shortened) post, never a loop.
    if (stopped.current === "too_large") stopped.current = null;
    return flush();
  }, [flush]);

  const reset = useCallback(() => {
    clearTimer();
    stopped.current = null;
    failed.current = false;
    savedSeq.current = changeSeq.current;
    setPending(false);
    setStatus("idle");
  }, []);

  const revision = useCallback(() => changeSeq.current, []);

  const blockReason = useCallback(() => {
    if (stopped.current) return stopped.current;
    if (!onlineRef.current) return "offline" as const;
    if (invalid.current) return "invalid" as const;
    if (failed.current) return "error" as const;
    return null;
  }, []);

  const settled = useCallback(
    (seq: number) => {
      clearTimer();
      stopped.current = null;
      failed.current = false;
      invalid.current = false;
      savedSeq.current = Math.max(savedSeq.current, seq);
      if (changeSeq.current === savedSeq.current) {
        setPending(false);
        setStatus("idle");
        return;
      }
      setPending(true);
      if (!onlineRef.current) {
        setStatus("offline");
        return;
      }
      setStatus("dirty");
      timer.current = setTimeout(() => {
        timer.current = null;
        void run();
      }, delay);
    },
    [delay, run],
  );

  useEffect(() => {
    onlineRef.current = online;
    if (!online) {
      clearTimer();
      if (changeSeq.current !== savedSeq.current && !stopped.current) setStatus("offline");
      return;
    }
    if (changeSeq.current !== savedSeq.current && !stopped.current && !failed.current) {
      setStatus("dirty");
      clearTimer();
      timer.current = setTimeout(() => {
        timer.current = null;
        void run();
      }, delay);
    }
  }, [online, delay, run]);

  useEffect(() => clearTimer, []);

  return { status, pending, savedAt, change, flush, retry, reset, revision, settled, blockReason };
}
