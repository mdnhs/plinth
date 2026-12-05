import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isProduction } from "@/server/env";
import { RasterizeSvgHarness } from "./rasterize-svg-harness";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** EXP-010: a dev-only page that exposes `rasterizeSvgToPng` to Playwright (e2e/design-system/rasterize-svg.spec.ts). */
export default function RasterizeSvgPage() {
  if (isProduction) notFound();
  return (
    <main className="p-space-8 text-foreground">
      <h1 className="text-heading-h1">SVG rasteriser harness</h1>
      <RasterizeSvgHarness />
    </main>
  );
}
