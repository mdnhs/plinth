import type { Context, ValidationTargets } from "hono";
import { validator } from "hono/validator";
import type { z } from "zod";
import { apiError } from "./error-handler";
import type { AppEnv } from "./types";

/** Whole path segments (lowercased) that name secrets; matched exactly so `code` or `keywords` stay visible. */
const SECRET_SEGMENTS = new Set([
  "password",
  "passphrase",
  "secret",
  "token",
  "totp",
  "totpcode",
  "otp",
  "authorization",
  "cookie",
  "apikey",
  "accesskey",
  "secretaccesskey",
  "ciphertext",
  "backupcode",
  "backupcodes",
]);
const isSecret = (segment: string) => SECRET_SEGMENTS.has(segment.toLowerCase());

/** Hono validator with a Zod schema; failures are 400 `validation_failed` with safe `issues`. */
export function validate<T extends z.ZodType, Target extends keyof ValidationTargets>(
  target: Target,
  schema: T,
) {
  return validator(target, (value, c) => {
    const result = schema.safeParse(value);
    if (result.success) return result.data as z.output<T>;
    const issues = result.error.issues.map((issue) => {
      const path = issue.path.map(String);
      // Never echo a secret field's name. Zod 4 messages do not echo input values.
      if (path.some(isSecret)) {
        return {
          path: path.map((p) => (isSecret(p) ? "[redacted]" : p)),
          message: "Invalid value",
        };
      }
      return { path, message: issue.message };
    });
    return apiError(c as Context<AppEnv>, 400, "validation_failed", "Validation failed", {
      issues,
    });
  });
}
