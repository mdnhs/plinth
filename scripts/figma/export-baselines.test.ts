import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  baselinePath,
  imageFromContent,
  parseManifest,
  pngSize,
  selectEntries,
} from "./export-baselines.mjs";
import { rateLimitMessage } from "./mcp-client.mjs";

const entry = { name: "calibration-button", nodeId: "59:366", project: "design-system" };

describe("pnpm figma:baselines", () => {
  it("[TOOL-024] parses the manifest and rejects bad or duplicate entries", () => {
    expect(parseManifest(JSON.stringify([entry]))).toEqual([entry]);
    expect(parseManifest("[]")).toEqual([]);
    expect(() => parseManifest("{}")).toThrow(/array/);
    expect(() => parseManifest(JSON.stringify([{ ...entry, nodeId: "59-366x" }]))).toThrow(
      /nodeId/,
    );
    expect(() => parseManifest(JSON.stringify([{ ...entry, name: "../x" }]))).toThrow(/name/);
    expect(() => parseManifest(JSON.stringify([{ ...entry, project: "phone" }]))).toThrow(
      /project/,
    );
    expect(() => parseManifest(JSON.stringify([entry, entry]))).toThrow(/duplicate/);
  });

  it("[TOOL-024] keeps a whole-pixel crop box and rejects a malformed one", () => {
    const cropped = { ...entry, crop: [20, 12, 400, 468] };
    expect(parseManifest(JSON.stringify([cropped]))).toEqual([cropped]);
    expect(() => parseManifest(JSON.stringify([{ ...entry, crop: [1, 2, 3] }]))).toThrow(/crop/);
    expect(() => parseManifest(JSON.stringify([{ ...entry, crop: [1, 2, 3, 4.5] }]))).toThrow(
      /crop/,
    );
  });

  it("[TOOL-025] the committed manifest is valid", () => {
    const text = readFileSync("e2e/figma-baseline/manifest.json", "utf8");
    expect(() => parseManifest(text)).not.toThrow();
  });

  it("[TOOL-026] selects named entries and rejects unknown names", () => {
    const input = { ...entry, name: "calibration-input", nodeId: "87:661" };
    const all = [entry, input];
    expect(selectEntries(all, [])).toEqual(all);
    expect(selectEntries(all, ["calibration-input"])).toEqual([input]);
    expect(() => selectEntries(all, ["nope"])).toThrow(/nope/);
  });

  it("[TOOL-027] writes to the path toHaveScreenshot resolves in that project", () => {
    expect(baselinePath("/repo", entry)).toBe(
      "/repo/e2e/figma-baseline/design-system/calibration-button.png",
    );
  });

  it("[TOOL-028] decodes the base64 PNG of an MCP image result", () => {
    const png = readFileSync("e2e/figma-baseline/design-system/calibration-button.png");
    const content = [
      { type: "image", mimeType: "image/png", data: png.toString("base64") },
      { type: "text", text: "IMPORTANT: Inform the user ..." },
    ];
    expect(imageFromContent(content).equals(png)).toBe(true);
    expect(pngSize(png)).toEqual({ width: 98, height: 38 });
    expect(() => imageFromContent([{ type: "text", text: "x" }])).toThrow(/no image/);
    expect(() =>
      imageFromContent([{ type: "image", data: Buffer.from("GIF89a").toString("base64") }]),
    ).toThrow(/PNG/);
  });
});

describe("Figma rate limit", () => {
  // Exact text the local Figma MCP returned on 2026-11-25, as ordinary content.
  const limited = [{ type: "text", text: "Rate limit exceeded, please try again tomorrow" }];

  it("[TOOL-029] is detected in any content item, case-insensitively", () => {
    expect(rateLimitMessage(limited)).toBe("Rate limit exceeded, please try again tomorrow");
    expect(
      rateLimitMessage([
        { type: "image", data: "" },
        { type: "text", text: "RATE LIMIT hit" },
      ]),
    ).toBe("RATE LIMIT hit");
    expect(rateLimitMessage([{ type: "text", text: '<symbol id="1:2" />' }])).toBeNull();
  });

  it("[TOOL-030] a rate-limited screenshot fails with that message, so no baseline is written", () => {
    expect(() => imageFromContent(limited)).toThrow(
      "Rate limit exceeded, please try again tomorrow",
    );
  });
});
