import { z } from "zod";

const httpUrl = z
  .string()
  .min(1, "is required")
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "must be an http(s) URL")
  .transform((value) => value.replace(/\/+$/, ""));

const schema = z.object({
  BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
  BETTER_AUTH_URL: httpUrl,
  NEXT_PUBLIC_SITE_URL: httpUrl,
  DATABASE_URL: z.string().startsWith("postgres", "must be a postgres connection string"),
});

export type Env = z.infer<typeof schema>;

/** Validates exactly the four deployment variables; anything else is ignored. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map(
    (issue) =>
      `${String(issue.path[0])} (${issue.message === "Invalid input: expected string, received undefined" ? "is required" : issue.message})`,
  );
  throw new Error(`Invalid environment variables: ${problems.join(", ")}`);
}

let cached: Env | undefined;

/** Parsed on first access so importing this module never crashes unrelated code or tests. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

export const env: Env = new Proxy({} as Env, {
  get: (_target, key: string) => getEnv()[key as keyof Env],
  ownKeys: () => Reflect.ownKeys(getEnv()),
  getOwnPropertyDescriptor: (_target, key) => Reflect.getOwnPropertyDescriptor(getEnv(), key),
});

/**
 * True in a production build and on the production server (`next build`, `next start`). Dev-only
 * routes such as the component gallery call `notFound()` when it is set. NODE_ENV is set by Next
 * itself; it is not one of the four deployment variables.
 */
export const isProduction: boolean = process.env.NODE_ENV === "production";
