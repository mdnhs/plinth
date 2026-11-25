import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("owner scripts documentation", () => {
  it("[PLT-017] owner:create and owner:reset exist and are documented in deployment.md and the auth spec", () => {
    const scripts = JSON.parse(read("package.json")).scripts as Record<string, string>;
    for (const name of ["owner:create", "owner:reset", "owner:create:test", "owner:reset:test"]) {
      expect(scripts[name], name).toBeTruthy();
    }
    expect(scripts["owner:create"]).toMatch(/scripts\/owner-create\.ts/);
    expect(scripts["owner:reset"]).toMatch(/scripts\/owner-reset\.ts/);

    const deployment = read("docs/deployment.md");
    for (const command of [
      "pnpm owner:create",
      "pnpm owner:reset",
      "pnpm owner:create:test",
      "pnpm owner:reset:test",
    ]) {
      expect(deployment, command).toContain(command);
    }

    const auth = read("docs/features/auth/spec.md");
    expect(auth).toMatch(/\*\*AUTH-010\*\* `pnpm owner:create`/);
    expect(auth).toMatch(/\*\*AUTH-011\*\* `pnpm owner:reset`/);
    expect(auth).toMatch(/\*\*AUTH-012\*\*/);
  });
});
