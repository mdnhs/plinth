import { expect, test, type Page } from "../support/gallery-test";

/*
 * In forced-colors mode (Windows High Contrast) Chrome drops box-shadow and maps border colours to the
 * system palette, so a focus indicator built from a 3px shadow (ring-focus, the Primary/Destructive glow)
 * disappears. Every keyboard-focusable control of these gallery sections must then show an outline of at
 * least 2px, on itself or on the box that carries its focus look (has-[:focus-visible]: Search Field,
 * Project Card). Normal mode is unchanged (the visual layer still compares against Figma).
 */
test.use({ forcedColors: "active" });

const sections: [caseId: string, section: string][] = [
  ["DSN-026", "button"],
  ["DSN-029", "icon-button"],
  ["DSN-035", "experience-card"],
  ["DSN-038", "project-card"],
  ["DSN-044", "input"],
  ["DSN-047", "textarea"],
  ["DSN-059", "radio"],
  ["DSN-062", "search-field"],
  ["DSN-065", "segmented-control"],
  ["DSN-068", "toast"],
  ["DSN-098", "tab"],
  ["DSN-110", "mobile-navbar"],
  ["DSN-113", "back-to-top"],
];

const focusable =
  'a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** For each focused control: the first box from it up to the section with a >= 2px outline, or why not. */
async function focusOutlines(page: Page, section: string) {
  const controls = page.locator(`section#${section}`).locator(focusable);
  const results: { control: string; outline: string }[] = [];
  for (const control of await controls.all()) {
    if (!(await control.isVisible())) continue;
    await control.focus();
    const r = await control.evaluate((el, id) => {
      if (document.activeElement !== el) return null; // inert or not focusable here
      const name = `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}"`;
      if (!el.matches(":focus-visible")) return { control: name, outline: "not focus-visible" };
      for (let n: Element | null = el; n && n.id !== id; n = n.parentElement) {
        const s = getComputedStyle(n);
        // "auto" is the browser's own focus ring (unstyled page content such as the gallery's footer
        // socials); it stays visible in forced colors.
        if (
          s.outlineStyle === "auto" ||
          (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2)
        )
          return { control: name, outline: "ok" };
      }
      const s = getComputedStyle(el);
      return { control: name, outline: `${s.outlineStyle} ${s.outlineWidth}` };
    }, section);
    if (r) results.push(r);
  }
  return results;
}

for (const [caseId, section] of sections) {
  test(`[${caseId}] ${section}: keyboard focus shows a 2px outline in forced colors`, async ({
    page,
  }) => {
    await page.goto(`/dev/components#${section}`);
    // Keyboard modality, so programmatic focus matches :focus-visible as after Tab.
    await page.keyboard.press("Tab");
    const results = await focusOutlines(page, section);
    expect(results.length, "focusable controls").toBeGreaterThan(0);
    expect(results.filter((r) => r.outline !== "ok")).toEqual([]);
  });
}
