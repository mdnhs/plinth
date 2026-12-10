import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PNG } from "pngjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { themeAccents } from "@/shared/lib/theme";
import {
  accentHex,
  defaultOgImage,
  ogImageContentType,
  ogImageSize,
} from "../server/og-image";

const settings = {
  title: "Alex Rivera",
  description: "Product engineer.",
  accent: "violet" as const,
};

function hexToRgb(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("default Open Graph image", () => {
  it("[SEO-005] renders a 1200x630 PNG from the site title, description and accent", async () => {
    expect(ogImageSize).toEqual({ width: 1200, height: 630 });
    expect(ogImageContentType).toBe("image/png");
    const res = await defaultOgImage({ getSettings: async () => settings });
    expect(res.headers.get("content-type")).toBe("image/png");
    const bytes = Buffer.from(await res.arrayBuffer());
    // PNG signature, then the IHDR chunk with width and height.
    expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(bytes.readUInt32BE(16)).toBe(1200);
    expect(bytes.readUInt32BE(20)).toBe(630);
    // The Figma OG background (#EFEFF1) is rendered without the old left accent bar.
    const png = PNG.sync.read(bytes);
    const at = (x: number, y: number) => {
      const i = (y * png.width + x) * 4;
      return [png.data[i], png.data[i + 1], png.data[i + 2]];
    };
    const [r, g, b] = at(12, 315);
    expect(r).toBeGreaterThanOrEqual(235);
    expect(g).toBeGreaterThanOrEqual(235);
    expect(b).toBeGreaterThanOrEqual(235);
    expect([r, g, b]).not.toEqual(hexToRgb(accentHex.violet));
  });

  it("[SEO-005] a non-Latin (Bengali) title still renders a PNG with the network unavailable", async () => {
    // ImageResponse downloads a Google font for glyphs its bundled font lacks; offline that must not fail the route.
    const fetchSpy = vi.fn(async () => {
      throw new Error("offline");
    });
    vi.stubGlobal("fetch", fetchSpy);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await defaultOgImage({
      getSettings: async () => ({
        title: "আলেক্স রিভেরা",
        description: "প্রোডাক্ট ইঞ্জিনিয়ার",
        accent: "green",
      }),
    });
    const bytes = Buffer.from(await res.arrayBuffer());
    expect(bytes.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect(bytes.readUInt32BE(16)).toBe(1200);
    expect(bytes.readUInt32BE(20)).toBe(630);
    // Observed (next 16.4.6): one download attempt to fonts.googleapis.com for Noto Sans Bengali, logged and ignored.
    expect(fetchSpy).toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
  });

  it("[SEO-005] the accent colours equal accent-500 of every accent in tokens.css", () => {
    const css = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");
    for (const accent of themeAccents) {
      const block = css.match(new RegExp(`\\[data-accent="${accent}"\\]\\s*\\{([^}]*)\\}`))?.[1];
      const value = block?.match(/--accent-500:\s*(#[0-9a-f]{6})/i)?.[1];
      expect(value, accent).toBeDefined();
      expect(accentHex[accent].toLowerCase(), accent).toBe(value!.toLowerCase());
    }
  });
});
