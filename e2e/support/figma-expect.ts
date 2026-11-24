import { expect, type Locator } from "@playwright/test";
import { compareFigma, type FigmaExpected, type FigmaTheme, type Measured } from "./figma-compare";
import { figmaData } from "./figma-data";
import { applyTheme } from "./theme";

export type { ComponentFigma, ShadowName, TextStyleName, TokenName } from "./figma-types";
export type { FigmaExpected, FigmaTheme };

/**
 * Strict layer of the design-system tests: sets the theme through the plinth-mode/plinth-accent
 * cookies (reloading if needed), then asserts the bounding box (±0.5px) and computed styles of the
 * element against the Figma values of one variant. Token colours are resolved for that theme from
 * docs/figma-design/tokens.json.
 */
export async function expectMatchesFigma(
  locator: Locator,
  expected: FigmaExpected,
  theme: FigmaTheme,
): Promise<void> {
  await applyTheme(locator.page(), theme);
  await locator.page().evaluate(() => document.fonts.ready);
  const box = await locator.boundingBox();
  if (!box) throw new Error(`expectMatchesFigma: ${locator} is not visible`);
  const styles = await locator.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      padding: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft],
      display: s.display,
      flexDirection: s.flexDirection,
      rowGap: s.rowGap,
      columnGap: s.columnGap,
      radius: [
        s.borderTopLeftRadius,
        s.borderTopRightRadius,
        s.borderBottomRightRadius,
        s.borderBottomLeftRadius,
      ],
      borderWidth: [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth],
      borderColor: [s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor],
      background: s.backgroundColor,
      color: s.color,
      fontFamily: s.fontFamily,
      fontSize: s.fontSize,
      lineHeight: s.lineHeight,
      fontWeight: s.fontWeight,
      letterSpacing: s.letterSpacing,
      boxShadow: s.boxShadow,
      opacity: s.opacity,
    };
  });
  const measured = { width: box.width, height: box.height, ...styles } as Measured;
  const problems = compareFigma(measured, expected, theme, figmaData());
  expect(
    problems,
    `${locator} differs from Figma in ${theme.mode}/${theme.accent}:\n${problems.join("\n")}`,
  ).toEqual([]);
}
