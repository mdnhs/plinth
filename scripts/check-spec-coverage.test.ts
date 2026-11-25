import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findUncovered } from "./check-spec-coverage.mjs";

const fx = (p: string) => new URL(`./__fixtures__/coverage/${p}`, import.meta.url).pathname;
const opts = (specs: string, tests: string) => ({
  specRoot: fx(specs),
  testRoots: [fx(tests)],
  testFileSuffixes: [".fixture-test.ts"],
});

describe("findUncovered", () => {
  it("[TOOL-001] reports a spec case that no test mentions", async () => {
    const result = await findUncovered(opts("specs-ok", "tests-partial"));
    expect(result.map((r) => r.id)).toEqual(["EXP-002"]);
    expect(result[0]?.spec).toMatch(/specs-ok\/EXP\/spec\.md$/);
  });

  it("[TOOL-002] returns nothing when every case has a test", async () => {
    expect(await findUncovered(opts("specs-ok", "tests-full"))).toEqual([]);
  });

  it("[TOOL-003] does not count skipped or todo tests as coverage", async () => {
    const result = await findUncovered(opts("specs-ok", "tests-skipped"));
    expect(result.map((r) => r.id)).toEqual(["EXP-002"]);
  });

  it("[TOOL-004] rejects duplicate case ids across specs", async () => {
    await expect(findUncovered(opts("specs-dup", "tests-full"))).rejects.toThrow(/EXP-001/);
  });

  it("[TOOL-005] a conditionally skipped test (skipIf) does not count as coverage", async () => {
    const result = await findUncovered(opts("specs-ok", "tests-skipif"));
    expect(result.map((r) => r.id)).toEqual(["EXP-002"]);
  });

  it("[TOOL-006] a skip whose id sits on the next line is detected, and the next test is unaffected", async () => {
    const result = await findUncovered({
      specRoot: fx("specs-three"),
      testRoots: [fx("tests-multiline")],
      testFileSuffixes: [".fixture-test.ts"],
    });
    expect(result.map((r) => r.id)).toEqual(["EXP-002"]);
  });

  it("[TOOL-007] a spec marked as a draft is not enforced yet", async () => {
    expect(await findUncovered(opts("specs-draft", "tests-partial"))).toEqual([]);
  });

  it("[TOOL-008] a spec marked in progress is not enforced until it is marked done", async () => {
    expect(await findUncovered(opts("specs-inprogress", "tests-partial"))).toEqual([]);
  });

  it("[TOOL-009] a spec marked done is enforced", async () => {
    const result = await findUncovered(opts("specs-done", "tests-partial"));
    expect(result.map((r) => r.id)).toEqual(["EXP-002"]);
  });

  it("[TOOL-010] includeInProgress audits draft and in-progress specs as if they were done", async () => {
    const result = await findUncovered({
      ...opts("specs-inprogress", "tests-partial"),
      includeInProgress: true,
    });
    expect(result.map((r) => r.id)).toEqual(["EXP-002"]);
  });
});

describe("delivered cases in an in-progress spec", () => {
  const roots: string[] = [];
  afterEach(async () => {
    await Promise.all(roots.splice(0).map((r) => rm(r, { recursive: true, force: true })));
  });

  async function setup(spec: string, test: string) {
    const root = await mkdtemp(join(tmpdir(), "spec-coverage-"));
    roots.push(root);
    await mkdir(join(root, "specs/EXP"), { recursive: true });
    await mkdir(join(root, "tests"), { recursive: true });
    await writeFile(join(root, "specs/EXP/spec.md"), spec);
    await writeFile(join(root, "tests/a.fixture-test.ts"), test);
    return {
      specRoot: join(root, "specs"),
      testRoots: [join(root, "tests")],
      testFileSuffixes: [".fixture-test.ts"],
    };
  }

  const spec = (delivered: string) =>
    [
      "# EXP",
      "",
      "**Status: in progress**",
      "",
      delivered,
      "",
      "- **EXP-001** one",
      "- **EXP-002** two",
      "- **EXP-003** three",
      "- **EXP-004** four (later phase)",
      "",
    ].join("\n");

  it("[TOOL-011] cases listed in a Delivered line are enforced although the spec is in progress", async () => {
    const options = await setup(
      spec("**Delivered: EXP-001..EXP-003**"),
      'it("[EXP-001] a", () => {});\n',
    );
    expect((await findUncovered(options)).map((r) => r.id)).toEqual(["EXP-002", "EXP-003"]);
  });

  it("[TOOL-012] a Delivered line takes single ids and ranges, and cases outside it stay unenforced", async () => {
    const options = await setup(
      spec("**Delivered: EXP-001, EXP-003**"),
      'it("[EXP-001] a", () => {});\nit("[EXP-003] c", () => {});\n',
    );
    expect(await findUncovered(options)).toEqual([]);
  });

  it("[TOOL-013] a Delivered id that the spec does not declare fails the check", async () => {
    const options = await setup(spec("**Delivered: EXP-001..EXP-005**"), "");
    await expect(findUncovered(options)).rejects.toThrow(/EXP-005/);
  });
});
