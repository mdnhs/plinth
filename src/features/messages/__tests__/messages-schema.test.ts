import { HONEYPOT_FIELD } from "../schemas/messages";
import { describe, expect, it } from "vitest";
import {
  MESSAGE_ERRORS,
  contactSubmissionSchema,
  inboxQuerySchema,
  messageInputSchema,
  messagePatchSchema,
} from "../schemas/messages";

const valid = {
  name: "Sample Sender",
  email: "sender@example.com",
  body: "A frontend role at your team",
  source: "section",
};

/** The field paths a value is refused at. */
function refusedAt(value: unknown): string[] {
  const result = messageInputSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
}

const repeat = (char: string, n: number) => Array.from({ length: n }, () => char).join("");

describe("messageInputSchema", () => {
  it("[MSG-004] accepts a valid message and NFC-normalises and trims every text", () => {
    const decomposed = "José"; // "José" with a combining accent
    const parsed = messageInputSchema.parse({
      ...valid,
      name: `  ${decomposed}  `,
      email: "  sender@example.com ",
      body: `  Caf${"é"} chat  `,
    });
    expect(parsed).toEqual({
      name: "José",
      email: "sender@example.com",
      body: "Café chat",
      source: "section",
    });
  });

  it("[MSG-004] a name is 1..80 code points (an emoji counts once)", () => {
    expect(refusedAt({ ...valid, name: "   " })).toEqual(["name"]);
    expect(refusedAt({ ...valid, name: repeat("a", 80) })).toEqual([]);
    expect(refusedAt({ ...valid, name: repeat("a", 81) })).toEqual(["name"]);
    expect(refusedAt({ ...valid, name: repeat("\u{1F600}", 80) })).toEqual([]);
    expect(messageInputSchema.safeParse({ ...valid, name: "" }).error?.issues[0]?.message).toBe(
      MESSAGE_ERRORS.nameRequired,
    );
  });

  it("[MSG-004] a name with CR, LF, a control or a bidi override/isolate character is refused", () => {
    for (const bad of [
      "Sample\rSender",
      "Sample\nSender",
      "Sample\r\nBcc: x@example.com",
      "Sample\u0000Sender",
      "Sample\u0085Sender",
      "Sample Sender",
      "Sample‮Sender",
      "Sample⁦Sender",
      "Sample⁩Sender",
    ]) {
      expect(refusedAt({ ...valid, name: bad }), JSON.stringify(bad)).toEqual(["name"]);
    }
  });

  it("[MSG-004] a Bengali name and body pass and are counted in code points", () => {
    const name = "রহিম উদ্দিন";
    const body = "আপনার পোর্টফোলিও দেখে ভালো লাগল।";
    expect(messageInputSchema.parse({ ...valid, name, body })).toMatchObject({ name, body });
    expect(refusedAt({ ...valid, name: repeat("র", 80) })).toEqual([]);
    expect(refusedAt({ ...valid, name: repeat("র", 81) })).toEqual(["name"]);
  });

  it("[MSG-004] an email needs one @, a dotted domain and no whitespace, separator, bracket, quote or control", () => {
    for (const good of ["a@b.co", "first.last+tag@sub.example.com", "রহিম@example.com"]) {
      expect(refusedAt({ ...valid, email: good }), good).toEqual([]);
    }
    for (const bad of [
      "",
      "ab",
      "no-at.example.com",
      "two@@example.com",
      "a@b@example.com",
      "a@localhost",
      "a@.com",
      "a@example.",
      "@example.com",
      "a b@example.com",
      "a@example.com,b@example.com",
      "a@example.com;b@example.com",
      "<a@example.com>",
      '"a"@example.com',
      "a'b@example.com",
      "a@example.com\r\nBcc: x@example.com",
      "a@exam\nple.com",
      "a\u0000@example.com",
      "a‮@example.com",
      `${repeat("a", 250)}@example.com`,
    ]) {
      expect(refusedAt({ ...valid, email: bad }), JSON.stringify(bad)).toEqual(["email"]);
    }
    // Surrounding whitespace (a pasted trailing line break) is trimmed, never stored.
    expect(messageInputSchema.parse({ ...valid, email: "a@example.com\r\n" }).email).toBe(
      "a@example.com",
    );
    expect(messageInputSchema.safeParse({ ...valid, email: "x" }).error?.issues[0]?.message).toBe(
      MESSAGE_ERRORS.email,
    );
  });

  it("[MSG-004] the email domain is lower-cased and the local part kept", () => {
    expect(messageInputSchema.parse({ ...valid, email: "Sender.A@Example.COM" }).email).toBe(
      "Sender.A@example.com",
    );
  });

  it("[MSG-004] a body of 2000 code points passes and 2001 is refused", () => {
    expect(refusedAt({ ...valid, body: repeat("a", 2000) })).toEqual([]);
    expect(refusedAt({ ...valid, body: repeat("a", 2001) })).toEqual(["body"]);
    expect(refusedAt({ ...valid, body: repeat("\u{1F600}", 2000) })).toEqual([]);
    expect(refusedAt({ ...valid, body: repeat("ব", 2001) })).toEqual(["body"]);
    expect(
      messageInputSchema.safeParse({ ...valid, body: repeat("a", 2001) }).error?.issues[0]?.message,
    ).toBe(MESSAGE_ERRORS.bodyTooLong);
    expect(refusedAt({ ...valid, body: " \n\n " })).toEqual(["body"]);
  });

  it("[MSG-004] body line breaks become \\n, more than two blank lines collapse, 50 lines at most", () => {
    const parsed = messageInputSchema.parse({
      ...valid,
      body: "One\r\nTwo\rThree\n\n\n\n\n\nFour",
    });
    expect(parsed.body).toBe("One\nTwo\nThree\n\n\nFour");
    expect(refusedAt({ ...valid, body: Array.from({ length: 50 }, () => "x").join("\n") })).toEqual(
      [],
    );
    expect(refusedAt({ ...valid, body: Array.from({ length: 51 }, () => "x").join("\n") })).toEqual(
      ["body"],
    );
  });

  it("[MSG-004] a body with another control or a bidi override character is refused", () => {
    for (const bad of ["nul\u0000", "esc\u001b[31m", "rtl‮evil", "iso⁧x"]) {
      expect(refusedAt({ ...valid, body: bad }), JSON.stringify(bad)).toEqual(["body"]);
    }
  });

  it("[MSG-004] a tab in the body becomes a space before the checks (a pasted tab is not refused)", () => {
    expect(messageInputSchema.parse({ ...valid, body: "tab\there\t\tand\tthere" }).body).toBe(
      "tab here  and there",
    );
    expect(refusedAt({ ...valid, body: "\t\t" })).toEqual(["body"]);
  });

  it("[MSG-004] lines of only spaces count as blank lines when runs of blank lines collapse", () => {
    expect(messageInputSchema.parse({ ...valid, body: "One\n \n\t\n  \n \nTwo" }).body).toBe(
      "One\n\n\nTwo",
    );
    expect(messageInputSchema.parse({ ...valid, body: "Keep  \n  indent" }).body).toBe(
      "Keep\n  indent",
    );
  });

  it("[MSG-004] a name or body made only of invisible characters counts as empty", () => {
    for (const invisible of ["​", "​‌‍", "⁠﻿", "ㅤ", "­"]) {
      const name = messageInputSchema.safeParse({ ...valid, name: invisible });
      expect(name.error?.issues[0]?.message, JSON.stringify(invisible)).toBe(
        MESSAGE_ERRORS.nameRequired,
      );
      const body = messageInputSchema.safeParse({ ...valid, body: ` ${invisible} ` });
      expect(body.error?.issues[0]?.message, JSON.stringify(invisible)).toBe(
        MESSAGE_ERRORS.bodyRequired,
      );
    }
    // A joiner inside a real name (an emoji sequence, a Bengali conjunct) is fine.
    expect(refusedAt({ ...valid, name: "Sam \u{1F469}‍\u{1F4BB}" })).toEqual([]);
    expect(refusedAt({ ...valid, name: "রহিম‍স" })).toEqual([]);
  });

  it("[MSG-004] a name or email with a bidi mark (LRM, RLM, ALM) is refused", () => {
    for (const mark of ["‎", "‏", "؜"]) {
      expect(refusedAt({ ...valid, name: `Sam${mark}` }), JSON.stringify(mark)).toEqual(["name"]);
      expect(
        refusedAt({ ...valid, email: `sam${mark}@example.com` }),
        JSON.stringify(mark),
      ).toEqual(["email"]);
    }
  });

  it("[MSG-004] the email local part and domain follow the address rules", () => {
    for (const good of [
      "a.b-c_d+e@example.co",
      "x@sub-domain.example.com",
      "x@xn--bcher-kva.example",
      "x@মাইসাইট.বাংলা",
    ]) {
      expect(refusedAt({ ...valid, email: good }), good).toEqual([]);
    }
    for (const bad of [
      ".a@example.com",
      "a.@example.com",
      "a..b@example.com",
      `${repeat("a", 65)}@example.com`,
      "a@-example.com",
      "a@example-.com",
      "a@exa_mple.com",
      "a@exa!mple.com",
      "a@example.123",
      `a@${repeat("b", 64)}.com`,
      "a@[127.0.0.1]",
      "a(comment)@example.com",
      "a\\b@example.com",
    ]) {
      expect(refusedAt({ ...valid, email: bad }), JSON.stringify(bad)).toEqual(["email"]);
    }
  });

  it("[MSG-004] the source is section or page", () => {
    expect(refusedAt({ ...valid, source: "page" })).toEqual([]);
    expect(refusedAt({ ...valid, source: "admin" })).toEqual(["source"]);
    expect(refusedAt({ name: 1, email: null })).toEqual(["name", "email", "body", "source"]);
  });

  it("[MSG-004] a refusal names the field but never echoes the submitted value", () => {
    const secret = "visible-secret-value";
    const result = messageInputSchema.safeParse({
      name: `${secret}\n`,
      email: `${secret}@`,
      body: repeat("z", 2001) + secret,
      source: "page",
    });
    expect(JSON.stringify(result.error?.issues)).not.toContain(secret);
  });

  it("[MSG-004] the submission adds an optional token and honeypot", () => {
    expect(
      contactSubmissionSchema.parse({ ...valid, token: "t", [HONEYPOT_FIELD]: "", extra: 1 }),
    ).toEqual({
      ...valid,
      token: "t",
      [HONEYPOT_FIELD]: "",
    });
    expect(contactSubmissionSchema.safeParse({ ...valid, token: "x".repeat(257) }).success).toBe(
      false,
    );
  });
});

describe("messagePatchSchema and inboxQuerySchema", () => {
  it("[MSG-006] a patch needs a change and an int4 version; unknown keys are refused", () => {
    expect(messagePatchSchema.safeParse({ version: 1 }).success).toBe(false);
    expect(messagePatchSchema.safeParse({ read: true, version: 0 }).success).toBe(false);
    expect(messagePatchSchema.safeParse({ read: true, version: 2_147_483_648 }).success).toBe(
      false,
    );
    expect(messagePatchSchema.safeParse({ read: true, version: 1, body: "x" }).success).toBe(false);
    expect(messagePatchSchema.parse({ status: "done", topic: null, version: 3 })).toEqual({
      status: "done",
      topic: null,
      version: 3,
    });
    expect(messagePatchSchema.safeParse({ status: "archived", version: 1 }).success).toBe(false);
  });

  it("[MSG-005] the query defaults to the New tab, trims the search and caps it at 100 characters", () => {
    expect(inboxQuerySchema.parse({})).toEqual({ status: "new" });
    expect(inboxQuerySchema.parse({ status: "all", q: "  job  " })).toEqual({
      status: "all",
      q: "job",
    });
    expect(inboxQuerySchema.parse({ q: "   " }).q).toBeUndefined();
    expect(inboxQuerySchema.safeParse({ q: "x".repeat(101) }).success).toBe(false);
    expect(inboxQuerySchema.safeParse({ status: "spam" }).success).toBe(false);
  });
});
