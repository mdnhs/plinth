import { describe, expect, it } from "vitest";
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
});
