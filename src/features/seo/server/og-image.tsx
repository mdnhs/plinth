import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { getSiteSettings } from "@/features/site-settings";
import type { ThemeAccent } from "@/shared/lib/theme";

const ogBgDataUri = `data:image/png;base64,${readFileSync(
  join(process.cwd(), "src/features/seo/assets/og-bg.png"),
).toString("base64")}`;

export const ogImageSize = { width: 1200, height: 630 } as const;
export const ogImageContentType = "image/png";
export const ogAccentBarWidth = 24;

/** accent-500 of each accent (src/styles/tokens.css; a unit test keeps them equal). ImageResponse has no CSS vars. */
export const accentHex: Record<ThemeAccent, string> = {
  green: "#22c55e",
  blue: "#3b82f6",
  violet: "#8b5cf6",
  orange: "#f97316",
  rose: "#f43f5e",
};

type OgSettings = { title: string; description: string; accent: ThemeAccent };
export type OgImageDeps = { getSettings?: () => Promise<OgSettings> };

/**
 * Default Open Graph image (SEO-005): site title, description and the active accent, 1200x630 PNG. It reads the
 * cached settings (tag `site-settings`), so the prerendered image is regenerated when the settings change. Uses
 * ImageResponse's bundled default font. Latin text renders without any network access; for glyphs that font lacks
 * (e.g. Bengali) ImageResponse tries to download a Noto font from fonts.googleapis.com while rendering, and if that
 * fails it logs the error and draws the image without those glyphs (unit-tested offline). A placeholder (OD-48):
 * the Figma-exact image with bundled Plinth fonts comes with the per-page OG slice.
 */
export async function defaultOgImage(deps: OgImageDeps = {}): Promise<ImageResponse> {
  const { title, description } = await (deps.getSettings ?? getSiteSettings)();
  return new ImageResponse(
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        background: "#efeff1",
        padding: "64px 72px",
        gap: 16,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders JSX via Satori, not Next/Image */}
      <img
        src={ogBgDataUri}
        alt=""
        width={1200}
        height={630}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: 1200,
          height: 630,
          objectFit: "cover",
        }}
      />
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div
          style={{
            fontSize: 76,
            fontWeight: 700,
            color: "#09090b",
            lineHeight: 1.08,
            letterSpacing: "-0.02em",
          }}
        >
          {title}
        </div>
        {description ? (
          <div
            style={{
              fontSize: 38,
              color: "#63636b",
              lineHeight: 1.35,
            }}
          >
            {description}
          </div>
        ) : null}
      </div>
    </div>,
    { ...ogImageSize },
  );
}
