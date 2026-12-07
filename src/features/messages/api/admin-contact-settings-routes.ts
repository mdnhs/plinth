import { Hono } from "hono";
import { z } from "zod";
import { requireOwner, type Auth } from "@/features/auth";
import { getDb } from "@/server/db/client";
import { validate, type AppEnv } from "@/server/middleware";
import { contactSettingsPatchSchema } from "../schemas/contact-settings";
import { MAX_VERSION } from "../schemas/messages";
import { readContactSettings, saveParsedContactSettings } from "../server/settings";
import { limitAdminBody, messagesFailure } from "./admin-messages-routes";
import type { MessagesDeps } from "./contact-routes";
import { messagesErrorHandler } from "./route-errors";

/** A settings card's save (MSG-008, MSG-030): its own fields and the version it was read at (0 before any save). */
const settingsSaveSchema = z
  .object({
    settings: contactSettingsPatchSchema,
    version: z.number().int().min(0).max(MAX_VERSION),
  })
  .strict();

/**
 * `/api/admin/contact-settings` (MSG-030): GET answers every setting with its version (uncached); PUT saves one card's
 * fields, version-checked (409 `version_conflict`, nothing written), and revalidates `contact` before answering
 * (MSG-008). Owner with a second factor, origin-checked, 16 KB cap.
 */
export function adminContactSettingsRoutes(resolveAuth: () => Auth, deps: MessagesDeps = {}) {
  const service = () => ({ db: deps.db?.() ?? getDb(), now: deps.now });
  const owner = requireOwner(resolveAuth);

  return new Hono<AppEnv>()
    .get("/", owner, async (c) => c.json({ settings: await readContactSettings(service()) }))
    .put("/", owner, limitAdminBody, validate("json", settingsSaveSchema), async (c) => {
      const { settings, version } = c.req.valid("json");
      const result = await saveParsedContactSettings(settings, version, service());
      if (!result.ok) {
        // Field paths are answered under `settings`, as the body sent them.
        if (result.code === "validation_failed") {
          return messagesFailure(c, {
            ...result,
            issues: result.issues.map((issue) => ({ ...issue, path: ["settings", ...issue.path] })),
          });
        }
        return messagesFailure(c, result);
      }
      return c.json({ settings: result.settings });
    })
    .onError(messagesErrorHandler);
}
