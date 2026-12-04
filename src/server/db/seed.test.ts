import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { SAMPLE_PROFILE } from "./seed-sample";
import * as seedModule from "./seed";

const root = join(__dirname, "..", "..", "..");
const importsSample = (text: string) => /(from|import)\s*\(?\s*["'][^"']*seed-sample["']/.test(text);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

describe("seed data", () => {
  it("[PRO-002] the default seed module carries no sample identity", () => {
    expect(Object.keys(seedModule)).not.toContain("PROFILE_DEFAULTS");
    const source = readFileSync(join(__dirname, "seed.ts"), "utf8");
    expect(source).not.toContain(SAMPLE_PROFILE.fullName);
    expect(importsSample(source)).toBe(false);
  });

  it("[PRO-002] runtime code never imports the sample seed (only tests, e2e and the seed script do)", () => {
    const offenders = walk(join(root, "src"))
      .filter((file) => /\.(ts|tsx|mts)$/.test(file))
      .filter((file) => !/\.test\.(ts|tsx)$/.test(file) && !file.endsWith("seed-sample.ts"))
      .filter((file) => {
        const text = readFileSync(file, "utf8");
        return importsSample(text) || text.includes(SAMPLE_PROFILE.fullName);
      })
      .map((file) => relative(root, file))
      // The dev-only design-system gallery and Figma-mirroring components keep their own Figma sample copy.
      .filter((file) => !file.includes("(dev)") && !file.startsWith("src/shared/ui/"));
    expect(offenders).toEqual([]);
  });
});
