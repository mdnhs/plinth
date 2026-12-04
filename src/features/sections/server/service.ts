import { cacheLife, cacheTag } from "next/cache";
import { cacheTags, commitAndRevalidate } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import type { HomepageLayout, HomepageLayoutUpdate } from "../schemas/sections";
import { readHomepageLayout, writeHomepageLayout } from "./queries";

export type SectionsServiceDeps = { db?: Db };

/** Cached homepage layout read tagged `homepage-layout` (`SEC-003`). */
export async function getHomepageLayout(): Promise<HomepageLayout> {
  "use cache";
  cacheTag(cacheTags.homepageLayout);
  cacheLife("max");
  return readHomepageLayout(getDb());
}

/** Versioned layout update with post-commit cache revalidation (`PLT-015`, `SEC-023`). */
export async function updateHomepageLayout(
  input: HomepageLayoutUpdate,
  deps: SectionsServiceDeps = {},
): Promise<HomepageLayout> {
  return commitAndRevalidate([cacheTags.homepageLayout], () =>
    writeHomepageLayout(deps.db ?? getDb(), input),
  );
}

