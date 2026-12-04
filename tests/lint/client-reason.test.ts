import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "vendor" ? [] : walk(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

// CLAUDE.md: "A client component needs a one-line reason comment." The comment sits above the directive.
describe("client component reason comments", () => {
  it("every \"use client\" module starts with a // client: <reason> line", () => {
    const missing = walk(join(root, "src"))
      .filter((file) => {
        const head = readFileSync(file, "utf8").split("\n").slice(0, 4);
        const directive = head.findIndex((line) => /^["']use client["'];?/.test(line.trim()));
        if (directive === -1) return false;
        return !head.slice(0, directive).some((line) => /^\/\/ client: \S/.test(line));
      })
      .map((file) => relative(root, file));
    expect(missing).toEqual([]);
  });
});
