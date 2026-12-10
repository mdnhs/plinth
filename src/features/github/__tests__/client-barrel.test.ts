import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const barrel = join(root, "src/features/github/client.tsx");

/** Resolves a relative or `@/` specifier to a source file; packages give null. */
function resolveImport(from: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) base = join(root, "src", specifier.slice(2));
  else if (specifier.startsWith(".")) base = resolve(dirname(from), specifier);
  else return null;
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, "index.ts"),
    join(base, "index.tsx"),
  ]) {
    if (existsSync(candidate) && /\.tsx?$/.test(candidate)) return candidate;
  }
  return null;
}

const SPECIFIERS = /(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\sfrom\s+)?["']([^"']+)["']/g;

/** Every source file reachable from `entry` through value imports (type-only imports are erased). */
function importGraph(entry: string): { files: Set<string>; packages: Set<string> } {
  const files = new Set<string>();
  const packages = new Set<string>();
  const queue = [entry];
  while (queue.length) {
    const file = queue.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(SPECIFIERS)) {
      if (/^(?:import|export)\s+type\s/.test(match[0])) continue;
      const specifier = match[1]!;
      const target = resolveImport(file, specifier);
      if (target) queue.push(target);
      else packages.add(specifier);
    }
  }
  return { files, packages };
}

describe("client barrel", () => {
  it("[GHB-022] client.tsx exports only the admin card and the Retry island", () => {
    const source = readFileSync(barrel, "utf8");
    const names = [...source.matchAll(/export\s*\{([^}]*)\}/g)]
      .flatMap((m) => m[1]!.split(","))
      .map((part) => part.trim().replace(/^type\s+/, ""))
      .filter(Boolean)
      .map((part) => part.split(/\s+as\s+/).pop()!);
    expect(names).toContain("GithubCard");
    for (const name of names) {
      expect(["GithubCard", "GithubCardProps", "RetryButton", "RetryButtonProps"]).toContain(name);
    }
    expect(source).not.toMatch(/export\s+\*/);
  });

  it("[GHB-022] nothing client.tsx imports reaches a server module, the server barrel or server-only", () => {
    const { files, packages } = importGraph(barrel);
    const relative = [...files].map((file) => file.slice(root.length + 1));
    expect(relative).toContain("src/features/github/components/admin/github-card.tsx");
    for (const file of relative) {
      expect(file, file).not.toMatch(/\/server\//);
      expect(file, file).not.toMatch(/^src\/server\//);
      expect(file, file).not.toBe("src/features/github/index.ts");
      expect(file, file).not.toMatch(/^src\/features\/[^/]+\/index\.tsx?$/);
    }
    expect([...packages]).not.toContain("server-only");
    expect([...packages]).not.toContain("next/headers");
    expect([...packages].filter((p) => p.startsWith("node:"))).toEqual([]);
    expect([...packages]).not.toContain("drizzle-orm");
  });
});
