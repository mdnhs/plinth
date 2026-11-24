import { join } from "node:path";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const eslint = new ESLint({ cwd: root });

async function lint(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath: join(root, filePath) });
  return result?.messages ?? [];
}

const code = 'import { HugeiconsIcon } from "@hugeicons/react";\nexport const v = HugeiconsIcon;\n';

describe("icon import lint rule", () => {
  it("[DSN-008] @hugeicons/* imports are reported outside src/shared/ui/icon", async () => {
    for (const file of ["src/features/x/uses-icons.tsx", "src/shared/ui/button.tsx"]) {
      const messages = await lint(code, file);
      expect(messages.some((m) => m.ruleId === "no-restricted-imports"), file).toBe(true);
    }
    const core = await lint(
      'import { Mail01Icon } from "@hugeicons/core-free-icons";\nexport const v = Mail01Icon;\n',
      "src/app/page.tsx",
    );
    expect(core.some((m) => m.ruleId === "no-restricted-imports")).toBe(true);
  });

  it("[DSN-008] src/shared/ui/icon may import @hugeicons/*", async () => {
    const messages = await lint(code, "src/shared/ui/icon/icon.tsx");
    expect(messages.filter((m) => m.ruleId === "no-restricted-imports")).toEqual([]);
  });
});
