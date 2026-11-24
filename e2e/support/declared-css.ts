import type { Locator } from "@playwright/test";

/**
 * The values a property is DECLARED with (not computed) in every style rule that matches the element,
 * walking @layer and @media blocks. A computed `bottom` shows 24px whether or not the declaration adds
 * `env(safe-area-inset-bottom)` (0 on desktop), so the declaration is what proves the inset is there.
 */
export function declaredValues(locator: Locator, property: string): Promise<string[]> {
  return locator.evaluate((el, prop) => {
    const out: string[] = [];
    const walk = (rules: CSSRuleList) => {
      for (const rule of Array.from(rules)) {
        if (rule instanceof CSSStyleRule) {
          let matches = false;
          try {
            matches = el.matches(rule.selectorText);
          } catch {
            matches = false;
          }
          if (matches) {
            const v = rule.style.getPropertyValue(prop);
            if (v) out.push(v.trim());
          }
          if (rule.cssRules?.length) walk(rule.cssRules);
        } else if ("cssRules" in rule && (rule as CSSGroupingRule).cssRules) {
          walk((rule as CSSGroupingRule).cssRules);
        }
      }
    };
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        walk(sheet.cssRules);
      } catch {
        // cross-origin sheet
      }
    }
    return out;
  }, property);
}
