import { graphemes } from "./format";

/** The longest `mailto:` link built (MSG-010): mail apps and browsers cut longer ones unpredictably. */
export const MAILTO_MAX_LENGTH = 2000;

/** The reply subject (MSG-010, OD-244): "Re: your message on <site title>". */
export function replySubject(siteTitle: string): string {
  const title = siteTitle.replace(/[\r\n]+/gu, " ").trim();
  return title ? `Re: your message on ${title}` : "Re: your message";
}

/** Percent-encodes every reserved character (`?`, `&`, `%`, `#`, `+`, `=`, `,`, `;` …) and line breaks. */
const encode = (value: string) => encodeURIComponent(value);

/**
 * A reply link (MSG-010, OD-244): `mailto:` with one recipient (percent-encoded except `@`, so a comma, `?` or `&`
 * in it can never add a second recipient or a `cc`/`bcc` header) and only the `subject` and `body` headers, both
 * percent-encoded; body line breaks become `%0D%0A`. The result is at most 2000 characters: the body is cut at a
 * grapheme boundary with "…" first. The only place the messages feature builds a `mailto:` link.
 */
export function replyMailto({
  to,
  subject,
  body = "",
}: {
  to: string;
  subject: string;
  body?: string;
}): string {
  const address = encode(to.trim()).replaceAll("%40", "@");
  const head = `mailto:${address}?subject=${encode(subject.replace(/[\r\n]+/gu, " "))}`;
  const text = body.replace(/\r\n?|\n/gu, "\r\n");
  const build = (value: string) => (value ? `${head}&body=${encode(value)}` : head);
  const full = build(text);
  if (full.length <= MAILTO_MAX_LENGTH) return full;
  // The longest grapheme prefix (plus "…") that fits, by binary search over the prefix length.
  const parts = graphemes(text);
  let low = 0;
  let high = parts.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (build(`${parts.slice(0, mid).join("")}…`).length <= MAILTO_MAX_LENGTH) low = mid;
    else high = mid - 1;
  }
  const cut = low > 0 ? build(`${parts.slice(0, low).join("").trimEnd()}…`) : head;
  if (cut.length <= MAILTO_MAX_LENGTH) return cut;
  // Only an absurdly long subject gets here: cut it without leaving half an escape.
  return head.slice(0, MAILTO_MAX_LENGTH).replace(/%[0-9A-F]?$/u, "");
}
