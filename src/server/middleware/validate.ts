import type { Context, ValidationTargets } from "hono";
import { validator } from "hono/validator";
import type { z } from "zod";
import { apiError } from "./error-handler";
import type { AppEnv } from "./types";

const SECRET = /pass(word|phrase)?|secret|token|totp|otp|code|key|authorization|cookie/i;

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
      // Never echo a secret field's name or any message that mentions it.
      if (path.some((p) => SECRET.test(p)) || SECRET.test(issue.message)) {
        return { path: path.map((p) => (SECRET.test(p) ? "[redacted]" : p)), message: "Invalid value" };
      }
      return { path, message: issue.message };
    });
    return apiError(c as Context<AppEnv>, 400, "validation_failed", "Validation failed", {
      issues,
    });
  });
}
