import { unstable_rethrow } from "next/navigation";
/** A Content item's count (sidebar and mobile Content rows) and its optional summary line (EXP-078, ADM-013). */
export type AdminNavCount = {
  count: number;
  summary?: string;
  /** `error` shows the summary line in the destructive colour (e.g. "3 logos missing", TEC-076). */
  tone?: "default" | "error";
  /**
   * `count` (default) is the plain total beside the item; `unread` is the drawn unread badge (`89:893`) on the
   * sidebar item and the tab bar badge (ADM-022), named "<Item>, N unread" (ADM-071), shown only while N > 0
   * (MSG-059).
   */
  variant?: "count" | "unread";
};

type NavCountProvider = () => Promise<AdminNavCount | null>;

const providers = new Map<string, NavCountProvider>();

/**
 * Registers the count shown next to an admin nav item (`href`, e.g. `/admin/experience`). Counts render only when
 * a feature provides one (ADM-012); `null` removes the provider.
 */
export function registerAdminNavCount(href: string, provider: NavCountProvider | null): void {
  if (provider) providers.set(href, provider);
  else providers.delete(href);
}

/** Every registered count by href. A provider that fails or returns `null` is left out (no count shown). */
export async function readAdminNavCounts(): Promise<Record<string, AdminNavCount>> {
  const entries = await Promise.all(
    [...providers.entries()].map(async ([href, provider]) => {
      try {
        const value = await provider();
        return value ? ([href, value] as const) : null;
      } catch (error) {
        // A Next prerender abort (a runtime prefetch ending, ADM-016) is not a failure: let React handle it.
        unstable_rethrow(error);
        console.error("admin nav count failed, no count shown:", href, error);
        return null;
      }
    }),
  );
  return Object.fromEntries(entries.filter((entry) => entry !== null));
}
