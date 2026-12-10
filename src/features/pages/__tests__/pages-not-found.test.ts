import { describe, expect, it } from "vitest";
import { buildNotFoundMetadata } from "../server/not-found-metadata";

describe("buildNotFoundMetadata", () => {
  it("[PGS-070] titles the 404 through the site template and keeps the site defaults", async () => {
    const meta = await buildNotFoundMetadata(async () => ({
      metadataBase: new URL("https://alexrivera.dev"),
      title: { default: "Alex Rivera", template: "%s · Alex Rivera" },
      description: "Portfolio",
    }));
    expect(meta.title).toEqual({ absolute: "Page not found · Alex Rivera" });
    // Next injects the noindex robots tag into every 404 response; no second tag from the page.
    expect(meta.robots).toBeUndefined();
    expect(meta.description).toBe("Portfolio");
  });
});
