import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const E2E_DIR = join(__dirname, "..");

function specFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "figma-baseline" || entry.name === "node_modules") return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return specFiles(path);
    return entry.name.endsWith(".spec.ts") ? [path] : [];
  });
}

// A spec that takes the shared e2e DB lock and never releases it holds it for the rest of its worker's life, and
// every other database spec then times out in beforeAll waiting for it (the full-run failure this guards against).
describe("e2e shared DB lock", () => {
  it("every spec that acquires the lock releases it in an afterAll", () => {
    const users = specFiles(E2E_DIR).filter((file) =>
      readFileSync(file, "utf8").includes("e2eDbLock("),
    );
    expect(users.length).toBeGreaterThan(0);
    const leaking = users.filter((file) => {
      const source = readFileSync(file, "utf8");
      const afterAll = source.split("test.afterAll(").slice(1);
      return (
        !source.includes(".acquire()") || !afterAll.some((body) => body.includes(".release()"))
      );
    });
    expect(leaking.map((file) => relative(E2E_DIR, file))).toEqual([]);
  });
});
