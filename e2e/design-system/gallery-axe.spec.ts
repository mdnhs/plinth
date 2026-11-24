import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../support/gallery-test";
import { applyTheme, type E2eTheme } from "../support/theme";

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

for (const theme of themes) {
  test(`[DSN-009] the whole gallery is axe clean in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components");
    await applyTheme(page, theme);
    // Two narrow exclusions, no rule is disabled:
    // - #calibration: the DSN-009/010 tolerance fixture, with deliberately wrong probes (a button that keeps
    //   its Light colours in Dark, an off-by-one button); it is not a component.
    // - the Dimmed Project Card's media title: Figma fades the media panel to 45% (DSN-037), and the panel
    //   repeats the card title as decoration (aria-hidden; WCAG 1.4.3 exempts pure decoration). The real
    //   title, the h3 below, keeps full contrast and is checked. Asserted here so the exclusion cannot hide
    //   real text; the design question is docs/figma-issues.md OD-46.
    const dimmedTitle = page.locator('[data-slot="media"].opacity-45 [data-slot="media-title"]');
    for (const t of await dimmedTitle.all()) {
      await expect(t).toHaveAttribute("aria-hidden", "true");
      const card = t.locator("xpath=ancestor::article[1]");
      await expect(card.getByRole("heading", { level: 3 })).toHaveText((await t.textContent())!);
    }
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .exclude("#calibration")
      .exclude('[data-slot="media"].opacity-45 [data-slot="media-title"]')
      .analyze();
    const summary = violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      targets: v.nodes.map((n) => n.target.join(" ")).slice(0, 10),
      count: v.nodes.length,
    }));
    expect(summary).toEqual([]);
  });
}
