import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { Db } from "@/server/db/client";
import { account, session as sessionTable } from "@/server/db/schema";
import { apiError, validate, type AppEnv } from "@/server/middleware";
import { budgets } from "@/server/rate-limit/budgets";
import { rateLimit, type RateLimitResult } from "@/server/rate-limit/postgres";
import { authDeps, type Auth } from "../server/auth";
import { hasSecondFactor, readFactorState, readSessionSecondFactor } from "../server/factors";
import { requireOwner } from "../server/require-owner";

export type AccountDeps = {
  db?: () => Db;
  rateLimit?: (ownerId: string) => Promise<RateLimitResult>;
};

const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword: z
    .string()
    .min(12, "Use at least 12 characters")
    .max(128, "Password must be at most 128 characters"),
});

const sessionIdParam = z.strictObject({
  id: z.string().min(1).max(128),
});

/** Server read of owner's credential updated time + active sessions for `/admin/settings`. */
export async function readOwnerSecuritySummary(
  db: Db,
  auth: Auth,
  requestHeaders: Headers,
  ownerId: string,
  ownerEmail: string,
) {
  const [current, acctRows, sessRows] = await Promise.all([
    auth.api.getSession({ headers: requestHeaders }),
    db
      .select({ updatedAt: account.updatedAt })
      .from(account)
      .where(and(eq(account.userId, ownerId), eq(account.providerId, "credential"))),
    db
      .select({
        id: sessionTable.id,
        userAgent: sessionTable.userAgent,
        ipAddress: sessionTable.ipAddress,
        createdAt: sessionTable.createdAt,
        updatedAt: sessionTable.updatedAt,
        expiresAt: sessionTable.expiresAt,
      })
      .from(sessionTable)
      .where(and(eq(sessionTable.userId, ownerId), gt(sessionTable.expiresAt, new Date())))
      .orderBy(desc(sessionTable.updatedAt)),
  ]);
  const currentSessionId = current?.session?.id ?? null;

  return {
    email: ownerEmail,
    passwordUpdatedAt: acctRows[0]?.updatedAt ? acctRows[0].updatedAt.toISOString() : null,
    sessions: sessRows.map((row) => ({
      id: row.id,
      current: row.id === currentSessionId,
      userAgent: row.userAgent,
      ipAddress: row.ipAddress,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
    })),
  };
}

/** `/api/admin/account` (`AUTH-035..039`): owner account overview and password rotation. */
export function adminAccountRoutes(resolveAuth: () => Auth, deps: AccountDeps = {}) {
  // The auth instance's own database (getDb() in the app), so a test-bound auth never reaches another database.
  const resolveDb = () => deps.db?.() ?? authDeps(resolveAuth()).db;
  const checkLimit =
    deps.rateLimit ??
    ((ownerId: string) => rateLimit("auth-password", ownerId, budgets.auth, { db: resolveDb() }));

  return new Hono<AppEnv>()
    .get("/", requireOwner(resolveAuth), async (c) => {
      const owner = c.get("owner")!;
      const db = resolveDb();
      const [[acct], factors] = await Promise.all([
        db
          .select({ updatedAt: account.updatedAt })
          .from(account)
          .where(and(eq(account.userId, owner.id), eq(account.providerId, "credential"))),
        readFactorState(db, owner.id),
      ]);

      return c.json({
        id: owner.id,
        email: owner.email,
        // From the factor rows (AUTH-069), like requireOwner, not from Better Auth's flag.
        twoFactorEnabled: hasSecondFactor(factors),
        passwordUpdatedAt: acct?.updatedAt ?? null,
      });
    })
    .post(
      "/password",
      requireOwner(resolveAuth),
      validate("json", changePasswordSchema),
      async (c) => {
        const owner = c.get("owner")!;
        const { currentPassword, newPassword } = c.req.valid("json");

        if (currentPassword === newPassword) {
          return c.json(
            {
              error: {
                code: "validation_failed",
                message: "Validation failed",
                issues: [{ path: ["newPassword"], message: "Choose a different password" }],
              },
            },
            400,
          );
        }

        const limited = await checkLimit(owner.id);
        if (!limited.ok) {
          c.header("Retry-After", String(limited.retryAfterSeconds));
          return apiError(c, 429, "rate_limited", "Too many attempts. Try again later.");
        }

        // Better Auth deletes every session and creates a new one; it keeps how this session passed (AUTH-044).
        const passed = await readSessionSecondFactor(resolveDb(), c.get("ownerSessionId")!);
        try {
          const authRes = await resolveAuth().api.changePassword({
            headers: c.req.raw.headers,
            body: { currentPassword, newPassword, revokeOtherSessions: true },
            asResponse: true,
          });
          if (!authRes.ok) {
            const payload = (await authRes.json().catch(() => null)) as {
              message?: string;
            } | null;
            const message = payload?.message ?? "Current password is incorrect";
            if (/password|invalid|incorrect/i.test(message)) {
              return c.json(
                {
                  error: {
                    code: "validation_failed",
                    message: "Validation failed",
                    issues: [
                      { path: ["currentPassword"], message: "Current password is incorrect" },
                    ],
                  },
                },
                400,
              );
            }
            return apiError(c, 400, "bad_request", message);
          }
          if (passed) {
            // Only the rotated session this request created (its token is in the body), never another
            // password-only session that appeared meanwhile (AUTH-065).
            const rotated = (await authRes
              .clone()
              .json()
              .catch(() => null)) as { token?: unknown } | null;
            if (typeof rotated?.token === "string" && rotated.token) {
              await resolveDb()
                .update(sessionTable)
                .set({ secondFactor: passed })
                .where(
                  and(
                    eq(sessionTable.userId, owner.id),
                    eq(sessionTable.token, rotated.token),
                    isNull(sessionTable.secondFactor),
                  ),
                );
            }
          }
          for (const setCookie of authRes.headers.getSetCookie?.() ?? []) {
            c.header("set-cookie", setCookie, { append: true });
          }
          return c.json({ changed: true });
        } catch (err) {
          const message =
            err && typeof err === "object" && "message" in err && typeof err.message === "string"
              ? err.message
              : "Current password is incorrect";
          if (/password|invalid|incorrect/i.test(message)) {
            return c.json(
              {
                error: {
                  code: "validation_failed",
                  message: "Validation failed",
                  issues: [{ path: ["currentPassword"], message: "Current password is incorrect" }],
                },
              },
              400,
            );
          }
          throw err;
        }
      },
    );
}

/** `/api/admin/sessions` (`AUTH-040..042`): list active sessions and revoke non-current devices. */
export function adminSessionRoutes(resolveAuth: () => Auth, deps: AccountDeps = {}) {
  // The auth instance's own database (getDb() in the app), so a test-bound auth never reaches another database.
  const resolveDb = () => deps.db?.() ?? authDeps(resolveAuth()).db;

  return new Hono<AppEnv>()
    .get("/", requireOwner(resolveAuth), async (c) => {
      const owner = c.get("owner")!;
      const auth = resolveAuth();
      const current = await auth.api.getSession({ headers: c.req.raw.headers });
      const currentSessionId = current?.session?.id ?? null;

      const rows = await resolveDb()
        .select({
          id: sessionTable.id,
          userAgent: sessionTable.userAgent,
          ipAddress: sessionTable.ipAddress,
          createdAt: sessionTable.createdAt,
          updatedAt: sessionTable.updatedAt,
          expiresAt: sessionTable.expiresAt,
        })
        .from(sessionTable)
        .where(and(eq(sessionTable.userId, owner.id), gt(sessionTable.expiresAt, new Date())))
        .orderBy(desc(sessionTable.updatedAt));

      return c.json({
        sessions: rows.map((row) => ({
          id: row.id,
          current: row.id === currentSessionId,
          userAgent: row.userAgent,
          ipAddress: row.ipAddress,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          expiresAt: row.expiresAt,
        })),
      });
    })
    .delete("/:id", requireOwner(resolveAuth), validate("param", sessionIdParam), async (c) => {
      const owner = c.get("owner")!;
      const { id } = c.req.valid("param");
      const current = await resolveAuth().api.getSession({ headers: c.req.raw.headers });
      if (current?.session?.id === id) {
        return c.json(
          {
            error: {
              code: "validation_failed",
              message: "Validation failed",
              issues: [{ path: ["id"], message: "Use Sign out to end your current session" }],
            },
          },
          400,
        );
      }

      const [deleted] = await resolveDb()
        .delete(sessionTable)
        .where(and(eq(sessionTable.id, id), eq(sessionTable.userId, owner.id)))
        .returning({ id: sessionTable.id });

      if (!deleted) {
        return apiError(c, 404, "not_found", "Session not found");
      }

      return c.json({ revoked: true, id: deleted.id });
    });
}
