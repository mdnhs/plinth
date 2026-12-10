import { unstable_rethrow } from "next/navigation";
import type { IconName } from "@/shared/ui/icon/icons";

export type OverviewStatsContribution = {
  unreadMessages?: number;
  publishedItems?: number;
  drafts?: number;
  hints?: {
    unreadMessages?: string;
    publishedItems?: string;
    drafts?: string;
  };
};

export type OverviewAttentionItem = {
  id: string;
  title: string;
  detail: string;
  /**
   * Text someone else typed (a visitor's name), drawn before `detail` as "<name> · <detail>" and isolated in `<bdi>`
   * so a right-to-left name cannot reorder the line (MSG-090). Optional: other sources keep `detail` alone.
   */
  detailName?: string;
  actionLabel: string;
  href: string;
  icon: IconName;
  tone?: "default" | "brand" | "danger";
  /** Higher first in the attention card (default 0; equal items keep the source order). Unread messages: 10. */
  priority?: number;
};

export type OverviewActivityItem = {
  id: string;
  /** Drawn SemiBold and isolated in `<bdi>` (a visitor's name may be right-to-left, MSG-090). */
  actor: string;
  verb: string;
  subject: string;
  relativeTime: string;
  icon: IconName;
};

export type OverviewChecklistItem = {
  id: string;
  label: string;
  done: boolean;
  href?: string;
};

export type OverviewSource = {
  id: string;
  stats?: () => Promise<OverviewStatsContribution> | OverviewStatsContribution;
  attention?: () => Promise<OverviewAttentionItem[]> | OverviewAttentionItem[];
  activity?: () => Promise<OverviewActivityItem[]> | OverviewActivityItem[];
  checklist?: () => Promise<OverviewChecklistItem[]> | OverviewChecklistItem[];
};

export type OverviewSnapshot = {
  stats: {
    unreadMessages: number;
    publishedItems: number;
    drafts: number;
    hints: {
      unreadMessages?: string;
      publishedItems?: string;
      drafts?: string;
    };
  };
  attention: OverviewAttentionItem[];
  activity: OverviewActivityItem[];
  checklist: OverviewChecklistItem[];
  completenessPercent: number;
  remainingChecks: number;
  failedSources: {
    stats: string[];
    attention: string[];
    activity: string[];
    checklist: string[];
  };
};

const sources = new Map<string, OverviewSource>();

/** Registers an admin Overview data contributor (`ADM-041..047`). Feature slices call this on import. */
export function registerOverviewSource(source: OverviewSource): void {
  sources.set(source.id, source);
}

/** Removes a registered Overview source (mainly for unit test teardown). */
export function unregisterOverviewSource(id: string): void {
  sources.delete(id);
}

/** Clears all registered Overview sources (tests only). */
export function clearOverviewSources(): void {
  sources.clear();
}

async function runSlot<T>(
  entries: Array<{ id: string; fn: () => Promise<T> | T }>,
): Promise<{ ok: Array<{ id: string; value: T }>; failed: string[] }> {
  const settled = await Promise.allSettled(
    entries.map((entry) => Promise.resolve().then(() => entry.fn())),
  );
  const ok: Array<{ id: string; value: T }> = [];
  const failed: string[] = [];
  settled.forEach((outcome, index) => {
    const id = entries[index]!.id;
    if (outcome.status === "fulfilled") {
      ok.push({ id, value: outcome.value });
    } else {
      // A Next prerender abort is not a failed source (ADM-016): it propagates for React to handle.
      unstable_rethrow(outcome.reason);
      failed.push(id);
    }
  });
  return { ok, failed };
}

/**
 * Collects Overview KPIs, attention items, activity, and profile completeness via `Promise.allSettled`
 * so a single failing slice leaves the other cards intact (`ADM-047`). Zero sources yield honest zeros (`ADM-042`).
 */
export async function collectOverviewData(): Promise<OverviewSnapshot> {
  const all = [...sources.values()];

  const [statsRes, attentionRes, activityRes, checklistRes] = await Promise.all([
    runSlot(all.flatMap((s) => (s.stats ? [{ id: s.id, fn: s.stats }] : []))),
    runSlot(all.flatMap((s) => (s.attention ? [{ id: s.id, fn: s.attention }] : []))),
    runSlot(all.flatMap((s) => (s.activity ? [{ id: s.id, fn: s.activity }] : []))),
    runSlot(all.flatMap((s) => (s.checklist ? [{ id: s.id, fn: s.checklist }] : []))),
  ]);

  let unreadMessages = 0;
  let publishedItems = 0;
  let drafts = 0;
  const hints: OverviewSnapshot["stats"]["hints"] = {};

  for (const { value } of statsRes.ok) {
    unreadMessages += value.unreadMessages ?? 0;
    publishedItems += value.publishedItems ?? 0;
    drafts += value.drafts ?? 0;
    if (value.hints?.unreadMessages) hints.unreadMessages = value.hints.unreadMessages;
    if (value.hints?.publishedItems) hints.publishedItems = value.hints.publishedItems;
    if (value.hints?.drafts) hints.drafts = value.hints.drafts;
  }

  // Stable sort: a higher priority first (the drawn card lists the unread messages first, 90:1188).
  const attention = attentionRes.ok
    .flatMap((item) => item.value)
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  const activity = activityRes.ok.flatMap((item) => item.value);
  const checklist = checklistRes.ok.flatMap((item) => item.value);

  const totalChecks = checklist.length;
  const doneChecks = checklist.filter((item) => item.done).length;
  const remainingChecks = totalChecks - doneChecks;
  const completenessPercent = totalChecks === 0 ? 0 : Math.round((doneChecks / totalChecks) * 100);

  return {
    stats: {
      unreadMessages,
      publishedItems,
      drafts,
      hints,
    },
    attention,
    activity,
    checklist,
    completenessPercent,
    remainingChecks,
    failedSources: {
      stats: statsRes.failed,
      attention: attentionRes.failed,
      activity: activityRes.failed,
      checklist: checklistRes.failed,
    },
  };
}
