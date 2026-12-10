import { describe, expect, it } from "vitest";
import { MAILTO_MAX_LENGTH, replyMailto, replySubject } from "../lib/mailto";

/** The query parameter names of a `mailto:` link, in order. */
function headers(link: string): string[] {
  const query = link.slice(link.indexOf("?") + 1);
  return query.split("&").map((pair) => pair.split("=")[0]!);
}

describe("replyMailto", () => {
  it("[MSG-010] builds the subject from the site title", () => {
    expect(replySubject("Alex Rivera")).toBe("Re: your message on Alex Rivera");
    expect(replySubject("A\r\nBcc: x@example.com")).toBe(
      "Re: your message on A Bcc: x@example.com",
    );
  });

  it("[MSG-010] encodes ?, &, %, #, + and line breaks in the subject and body", () => {
    const link = replyMailto({
      to: "sender.a@example.com",
      subject: "Re: 50% & more? #1 + you",
      body: "Hi?\r\nA & B = 100%\n#tag + more\rEnd",
    });
    expect(link).toBe(
      "mailto:sender.a@example.com?subject=Re%3A%2050%25%20%26%20more%3F%20%231%20%2B%20you" +
        "&body=Hi%3F%0D%0AA%20%26%20B%20%3D%20100%25%0D%0A%23tag%20%2B%20more%0D%0AEnd",
    );
    expect(headers(link)).toEqual(["subject", "body"]);
    expect(decodeURIComponent(link.split("&body=")[1]!)).toBe(
      "Hi?\r\nA & B = 100%\r\n#tag + more\r\nEnd",
    );
  });

  it("[MSG-010] a crafted address can never add a recipient or a cc/bcc header", () => {
    const link = replyMailto({
      to: "a@example.com?cc=evil@example.com&bcc=x@example.com,b@example.com",
      subject: "Re",
      body: "x&cc=evil@example.com",
    });
    expect(headers(link)).toEqual(["subject", "body"]);
    expect(
      link.startsWith(
        "mailto:a@example.com%3Fcc%3Devil@example.com%26bcc%3Dx@example.com%2Cb@example.com?",
      ),
    ).toBe(true);
    expect(link).not.toMatch(/[?&](cc|bcc|to)=/u);
  });

  it("[MSG-010] omits an empty body", () => {
    expect(replyMailto({ to: "a@example.com", subject: "Re" })).toBe(
      "mailto:a@example.com?subject=Re",
    );
  });

  it("[MSG-010] cuts a long body at a grapheme boundary with … so the link is at most 2000 characters", () => {
    const body = "👩‍💻".repeat(400) + "x".repeat(1000);
    const link = replyMailto({ to: "a@example.com", subject: "Re: your message on Site", body });
    expect(link.length).toBeLessThanOrEqual(MAILTO_MAX_LENGTH);
    const sent = decodeURIComponent(link.split("&body=")[1]!);
    expect(sent.endsWith("…")).toBe(true);
    // Whole graphemes only: what is left before "…" is a prefix of the original body.
    expect(body.startsWith(sent.slice(0, -1))).toBe(true);
    expect([...sent.slice(0, -1)].length % 3).toBe(0); // 👩‍💻 is 3 code points (a ZWJ sequence)
    // As long as possible: one more encoded 👩‍💻 (27 characters) would not fit.
    expect(link.length).toBeGreaterThan(MAILTO_MAX_LENGTH - 27);
    const short = replyMailto({ to: "a@example.com", subject: "Re", body: "x".repeat(10) });
    expect(short).toBe(`mailto:a@example.com?subject=Re&body=${"x".repeat(10)}`);
  });
});
