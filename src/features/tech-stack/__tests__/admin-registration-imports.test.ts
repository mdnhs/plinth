import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
// Content features whose server module registers a Sections summary, a nav count or an Overview source.
const features = ["experience", "projects", "education", "tech-stack"];
const entries = ["src/app/(admin)/layout.tsx", "src/app/(admin)/admin/(shell)/page.tsx"];

describe("admin entry points register every content feature", () => {
  for (const entry of entries) {
    for (const feature of features) {
      it(`[TEC-078] ${entry} imports @/features/${feature}`, () => {
        const src = readFileSync(join(root, entry), "utf8");
        expect(src).toMatch(new RegExp(`^import "@/features/${feature}";$`, "m"));
      });
    }
  }
});
