import { Hono } from "hono";
import { requireOwner, type Auth } from "@/features/auth";
import type { KeySource } from "@/server/crypto/secrets";
import { getDb, type Db } from "@/server/db/client";
import { validate, type AppEnv } from "@/server/middleware";
import {
  secretKeyParam,
  secretValueBody,
  settingsPatchSchema,
  toPublicSettings,
  type SiteSettings,
} from "../schemas/settings";
import { readSiteSettings } from "../server/queries";
import {
  getSiteSettings,
  listSecretStatus,
  putSecret,
  removeSecret,
  updateSiteSettings,
} from "../server/service";

/** Injectable collaborators; tests bind them to the test database. Defaults are the process database and cache. */
export type SettingsDeps = {
  db?: () => Db;
  keySource?: KeySource;
  /** The public read; defaults to the cached `getSiteSettings`. */
  getSettings?: () => Promise<SiteSettings>;
};

export const PUBLIC_SETTINGS_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

/** `GET /api/settings/public` (SET-005): public fields only, CDN-cacheable; cookies are never read. */
export function publicSettingsRoutes(deps: SettingsDeps = {}) {
  const read = deps.getSettings ?? getSiteSettings;
  return new Hono<AppEnv>().get("/", async (c) => {
    const settings = await read();
    c.header("Cache-Control", PUBLIC_SETTINGS_CACHE_CONTROL);
    return c.json(toPublicSettings(settings));
  });
}

/** `/api/admin/settings` (SET-006..008): every route is guarded by requireOwner, before validation. */
export function adminSettingsRoutes(resolveAuth: () => Auth, deps: SettingsDeps = {}) {
  const service = () => ({ db: deps.db?.() ?? getDb(), keySource: deps.keySource });
  return (
    new Hono<AppEnv>()
      // Uncached: the editor needs the current version.
      .get("/", requireOwner(resolveAuth), async (c) =>
        c.json(await readSiteSettings(service().db)),
      )
      .patch("/", requireOwner(resolveAuth), validate("json", settingsPatchSchema), async (c) =>
        c.json(await updateSiteSettings(c.req.valid("json"), service())),
      )
      .get("/secrets", requireOwner(resolveAuth), async (c) =>
        c.json(await listSecretStatus(service())),
      )
      .put(
        "/secrets/:key",
        requireOwner(resolveAuth),
        validate("param", secretKeyParam),
        validate("json", secretValueBody),
        async (c) => {
          const { key } = c.req.valid("param");
          return c.json(await putSecret(key, c.req.valid("json").value, service()));
        },
      )
      .delete(
        "/secrets/:key",
        requireOwner(resolveAuth),
        validate("param", secretKeyParam),
        async (c) => c.json(await removeSecret(c.req.valid("param").key, service())),
      )
  );
}
