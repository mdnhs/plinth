import { budgets } from "./budgets";
import { rateLimit, type RateLimitDeps, type RateLimitResult } from "./postgres";

/** Bucket names in `rate_limit.name`: presign and media processing are counted separately (EXP-090). */
export const UPLOAD_PRESIGN_BUCKET = "upload";
export const MEDIA_PROCESS_BUCKET = "media-process";

/** Spends one presign token of the owner's `upload` budget (MED-004). */
export function limitUploadPresign(
  ownerId: string,
  deps?: RateLimitDeps,
): Promise<RateLimitResult> {
  return rateLimit(UPLOAD_PRESIGN_BUCKET, ownerId, budgets.upload, deps);
}

/** Spends one media processing token of the owner's `mediaProcess` budget (EXP-012, PRO-016). */
export function limitMediaProcess(ownerId: string, deps?: RateLimitDeps): Promise<RateLimitResult> {
  return rateLimit(MEDIA_PROCESS_BUCKET, ownerId, budgets.mediaProcess, deps);
}
