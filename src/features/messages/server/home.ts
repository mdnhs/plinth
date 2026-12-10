import { hasLetsTalkContent } from "../lib/visibility";
import type { LetsTalkContent } from "../schemas/contact-settings";
import { getLetsTalkContent } from "./settings";

/**
 * The home section's data (MSG-070): the cached Let's Talk content and whether any block renders (MSG-011: the
 * section exists only then). Tagged `contact`, `site-settings` and `profile` through `getLetsTalkContent`.
 */
export async function getLetsTalkHome(): Promise<{ content: LetsTalkContent; visible: boolean }> {
  const content = await getLetsTalkContent();
  return { content, visible: hasLetsTalkContent(content) };
}
