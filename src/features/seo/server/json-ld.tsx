// Server component helper (no "use client"): renders a static, non-executable JSON-LD script.

const unsafe: Record<string, string> = {
  "<": "\\u003c",
  ">": "\\u003e",
  "&": "\\u0026",
  "\u2028": "\\u2028",
  "\u2029": "\\u2029",
};

/**
 * JSON for a `<script type="application/ld+json">` (SEO-006). `<`, `>` and `&` are written as JSON unicode
 * escapes, so no `</script>` or `<!--` can appear and content cannot leave the tag; U+2028/2029 are escaped too.
 * JSON.parse of the result gives back the original data.
 */
export function jsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, (c) => unsafe[c]!);
}

/** JSON-LD is data, not script: the browser never executes it, so the CSP does not apply to it. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />;
}
