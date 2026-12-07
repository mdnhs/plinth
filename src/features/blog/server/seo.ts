import type { SeoRuleOutcome } from "@/features/seo";
import { effectiveMetaTitle } from "../lib/format";
import { BLOG_LIMITS, codePointLength } from "../schemas/post";
import type { PublicPostHead } from "./queries";

export const BLOG_TITLE_LENGTH_RULE_ID = "blog-title-length";

/**
 * BLG-079 (Figma issue row `2088:16732`, OD-202): public posts whose effective meta title (`metaTitle`, else
 * "<Title> · <Full name>") is over 60 code points. Severity `warning` (the drawn note-edit tile). The detail names the
 * first offender in public order, and the action opens its editor on the Meta title field.
 */
export function blogTitleLengthRule(
  posts: readonly PublicPostHead[],
  fullName: string,
): SeoRuleOutcome {
  const long = posts.filter(
    (post) => codePointLength(effectiveMetaTitle(post, fullName)) > BLOG_LIMITS.metaTitle,
  );
  const first = long[0];
  return {
    id: BLOG_TITLE_LENGTH_RULE_ID,
    passed: long.length === 0,
    severity: "warning",
    title:
      long.length === 1
        ? `1 blog title is longer than ${BLOG_LIMITS.metaTitle} characters`
        : `${long.length} blog titles are longer than ${BLOG_LIMITS.metaTitle} characters`,
    detail: first
      ? `“${first.title}” gets cut off in results.`
      : "Long titles get cut off in results.",
    fixHref: first ? `/admin/blog/${first.id}?focus=meta-title` : "/admin/blog",
    fixLabel: "Shorten title",
  };
}
