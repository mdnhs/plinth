import { Hono } from "hono";
import { requireOwner, type Auth } from "@/features/auth";
import { getDb, type Db } from "@/server/db/client";
import { validate, type AppEnv } from "@/server/middleware";
import { homepageLayoutUpdateSchema } from "../schemas/sections";
import { readHomepageLayout } from "../server/queries";
import { updateHomepageLayout } from "../server/service";

export type SectionsDeps = {
  db?: () => Db;
};

/** `/api/admin/sections` (`SEC-035..039`): owner-guarded read & atomic layout replacement. */
export function adminSectionsRoutes(resolveAuth: () => Auth, deps: SectionsDeps = {}) {
  const resolveDb = () => deps.db?.() ?? getDb();
  return new Hono<AppEnv>()
    .get("/", requireOwner(resolveAuth), async (c) =>
      c.json(await readHomepageLayout(resolveDb())),
    )
    .put(
      "/",
      requireOwner(resolveAuth),
      validate("json", homepageLayoutUpdateSchema),
      async (c) => c.json(await updateHomepageLayout(c.req.valid("json"), { db: resolveDb() })),
    );
}

