import { expect, type Locator } from "@playwright/test";

/**
 * Strict check of a stroke drawn as an inset box-shadow (`inset 0 0 0 <width> var(--<token>)`), used where Figma
 * has a 1.5px border: Chrome rounds a 1.5px CSS border down to 1px at device scale 1, the shadow keeps it.
 * The computed box-shadow must equal the one the same declaration gives on a probe element, so the width
 * and the token colour (in the active theme) are both asserted; the element must have no CSS border.
 */
export async function expectInsetBorder(locator: Locator, width: number, token: string) {
  const { actual, expected, border } = await locator.evaluate(
    (el, [w, t]) => {
      const probe = document.createElement("div");
      probe.style.boxShadow = `inset 0 0 0 ${w}px var(--${t})`;
      document.body.append(probe);
      const expected = getComputedStyle(probe).boxShadow;
      probe.remove();
      const s = getComputedStyle(el);
      // Tailwind's empty ring/shadow placeholder layers are not part of the stroke.
      const actual = s.boxShadow
        .replace(/(rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(, )?)+/g, "")
        .replace(/, $/, "");
      return { actual, expected, border: s.borderTopWidth };
    },
    [width, token] as const,
  );
  expect(actual, `${locator} inset ${width}px ${token} stroke`).toBe(expected);
  expect(border).toBe("0px");
}
