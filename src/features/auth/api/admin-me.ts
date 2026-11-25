import { Hono } from "hono";
import type { AppEnv } from "@/server/middleware";
import { requireOwner } from "../server/require-owner";
import type { Auth } from "../server/auth";

/** `GET /api/admin/me`: the signed-in owner (AUTH-013). Guarded by requireOwner. */
export function adminMe(resolveAuth: () => Auth) {
  return new Hono<AppEnv>().get("/", requireOwner(resolveAuth), (c) => {
    const owner = c.get("owner");
    return c.json({ id: owner?.id, email: owner?.email });
  });
}
