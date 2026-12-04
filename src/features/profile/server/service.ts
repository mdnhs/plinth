import { cacheLife, cacheTag } from "next/cache";
import { cacheTags, commitAndRevalidate } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import type {
  AdminProfileState,
  ProfileVersionedInput,
  PublishedProfile,
} from "../schemas/profile";
import {
  clearProfileDraft,
  readPublishedProfile,
  resolveHeroProofStats,
  type HeroProofStat,
  writeProfileDraft,
  writePublishedProfile,
} from "./queries";

export type ProfileServiceDeps = { db?: Db };

/**
 * Cached public profile read (`PRO-002`): tagged with both `profile` and `site-settings` so
 * publishing profile changes or changing R2 public base URL refreshes public consumers together.
 * `null` until the owner publishes a profile.
 */
export async function getPublishedProfile(): Promise<PublishedProfile | null> {
  "use cache";
  cacheTag(cacheTags.profile, cacheTags.siteSettings);
  cacheLife("max");
  return readPublishedProfile(getDb());
}

/**
 * Cached hero proof stats (`OD-84`, Figma `2019:1867`): whatever the registered slice sources return. Tagged
 * `profile` so a publish refreshes it; a slice that registers a source revalidates this tag when its data changes.
 */
export async function getHeroProofStats(): Promise<HeroProofStat[]> {
  "use cache";
  cacheTag(cacheTags.profile);
  cacheLife("max");
  return resolveHeroProofStats();
}

/** Saves a draft without touching published columns or revalidating public cache (`PRO-003`). */
export async function saveProfileDraft(
  input: ProfileVersionedInput,
  deps: ProfileServiceDeps = {},
): Promise<AdminProfileState> {
  return writeProfileDraft(deps.db ?? getDb(), input);
}

/** Publishes profile updates atomically and revalidates `profile` + `site-settings` (`PRO-004`). */
export async function publishProfile(
  input: ProfileVersionedInput,
  deps: ProfileServiceDeps = {},
): Promise<AdminProfileState> {
  return commitAndRevalidate([cacheTags.profile, cacheTags.siteSettings], () =>
    writePublishedProfile(deps.db ?? getDb(), input),
  );
}

/** Discards the uncommitted draft (`PRO-005`). */
export async function discardProfileDraft(
  version: number,
  deps: ProfileServiceDeps = {},
): Promise<AdminProfileState> {
  return clearProfileDraft(deps.db ?? getDb(), version);
}

