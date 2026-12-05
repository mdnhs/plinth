import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

// Importing the layout would pull in auth and the database; the segment config is read from the source instead.
const source = (file: string) =>
  readFileSync(join(process.cwd(), "src/app/(admin)/admin/(shell)", file), "utf8");

describe("admin shell segment config (ADM-009)", () => {
  it("[ADM-009] the auth-gated shell layout opts out of instant-navigation validation", () => {
    // Without it, next dev reports "uncached data during prerendering or a navigation" at requireAdminPage
    // (getSession) on every admin page, and the runtime prefetch prerenders the shell's uncached reads.
    expect(source("layout.tsx")).toMatch(/^export const instant = false;$/m);
  });

  it("[ADM-009] every admin page folder has its own loading boundary below the blocking layout", () => {
    // An ancestor boundary does not cover client navigations between sibling pages: next dev reported "uncached
    // data during prerendering or a navigation" for /admin/profile and /admin/seo until each segment had one.
    expect(source("loading.tsx")).toMatch(/export default function/);
    const root = join(process.cwd(), "src/app/(admin)/admin/(shell)");
    const missing = (readdirSync(root, { recursive: true }) as string[])
      .filter((file) => file.endsWith("page.tsx") && file !== "page.tsx")
      .map((file) => dirname(file))
      .filter((dir) => !existsSync(join(root, dir, "loading.tsx")));
    expect(missing).toEqual([]);
  });
});
