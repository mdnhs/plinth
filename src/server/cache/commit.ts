import { revalidateTag } from "next/cache";

/** The write is committed but one or more cache tags could not be revalidated. */
export class RevalidateFailedError extends Error {
  constructor(readonly tags: string[]) {
    super(`Saved, but refresh failed for tags: ${tags.join(", ")}`);
    this.name = "RevalidateFailedError";
  }
}

/**
 * Runs `work` once, then revalidates every tag (deduplicated). `{ expire: 0 }` expires the entry at once, so the
 * next read blocks on fresh data (read-your-writes); `updateTag` is Server Action only, so route handlers use this.
 * A failing tag does not stop the others; failures are reported together. If `work` throws, nothing is revalidated.
 */
export async function commitAndRevalidate<T>(tags: string[], work: () => Promise<T>): Promise<T> {
  const result = await work();
  const failed: string[] = [];
  for (const tag of new Set(tags)) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch (error) {
      console.error("revalidate failed", tag, error);
      failed.push(tag);
    }
  }
  if (failed.length > 0) throw new RevalidateFailedError(failed);
  return result;
}
