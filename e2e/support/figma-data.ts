// Node-side loader for the values behind ComponentFigma: token hex per theme, text styles and shadows.
import { loadFigmaSource, type FigmaSource } from "../../scripts/figma/build-figma-types.mjs";

let cached: FigmaSource | undefined;

/** Read once per worker (Vitest and Playwright both run from the repository root) from docs/figma-design/tokens.json, tokens-extra.md and src/styles. */
export function figmaData(): FigmaSource {
  cached ??= loadFigmaSource(process.cwd());
  return cached;
}
