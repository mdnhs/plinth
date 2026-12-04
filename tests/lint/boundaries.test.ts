import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ESLint } from "eslint";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = process.cwd();
const tmpA = join(root, "src/features/archa");
const tmpB = join(root, "src/features/archb");
const eslint = new ESLint({ cwd: root });

async function lint(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath: join(root, filePath) });
  return result?.messages ?? [];
}

beforeAll(() => {
  mkdirSync(join(tmpB, "components"), { recursive: true });
  writeFileSync(join(tmpB, "index.ts"), "export const b = 1;\n");
  writeFileSync(join(tmpB, "components/x.ts"), "export const x = 1;\n");
  writeFileSync(join(tmpB, "client.ts"), "export const c = 1;\n");
  mkdirSync(tmpA, { recursive: true });
  writeFileSync(join(tmpA, "index.ts"), "export const a = 1;\n");
});

afterAll(() => {
  rmSync(tmpA, { recursive: true, force: true });
  rmSync(tmpB, { recursive: true, force: true });
});

describe("architecture lint rules", () => {
  it("[ARCH-001] shared code may not import from features", async () => {
    const messages = await lint(
      'import { a } from "@/features/archa";\nexport const v = a;\n',
      "src/shared/lib/example.ts",
    );
    expect(messages.some((m) => m.ruleId?.startsWith("boundaries/"))).toBe(true);
  });

  it("[ARCH-002] a feature may import another feature only through its index", async () => {
    const deep = await lint(
      'import { x } from "@/features/archb/components/x";\nexport const v = x;\n',
      "src/features/archa/uses-deep.ts",
    );
    expect(deep.some((m) => m.ruleId?.startsWith("boundaries/"))).toBe(true);

    const viaIndex = await lint(
      'import { b } from "@/features/archb";\nexport const v = b;\n',
      "src/features/archa/uses-index.ts",
    );
    expect(viaIndex.filter((m) => m.ruleId?.startsWith("boundaries/"))).toEqual([]);

    // The "use client" barrel is the second public entry point (client code must not pull index.ts's server code).
    const viaClient = await lint(
      'import { c } from "@/features/archb/client";\nexport const v = c;\n',
      "src/features/archa/uses-client.ts",
    );
    expect(viaClient.filter((m) => m.ruleId?.startsWith("boundaries/"))).toEqual([]);
  });

  it("[ARCH-005] a feature may import its own internal files", async () => {
    const messages = await lint(
      'import { x } from "@/features/archb/components/x";\nexport const v = x;\n',
      "src/features/archb/uses-own.ts",
    );
    expect(messages.filter((m) => m.ruleId?.startsWith("boundaries/"))).toEqual([]);
  });

  it("[ARCH-003] process.env is not allowed outside src/server/env.ts", async () => {
    const messages = await lint(
      "export const v = process.env.FOO;\n",
      "src/features/archa/reads-env.ts",
    );
    expect(messages.some((m) => m.ruleId === "no-restricted-properties")).toBe(true);
  });

  it("[ARCH-004] src/server/env.ts may read process.env", async () => {
    const messages = await lint("export const v = process.env.FOO;\n", "src/server/env.ts");
    expect(messages.filter((m) => m.ruleId === "no-restricted-properties")).toEqual([]);
  });
});
