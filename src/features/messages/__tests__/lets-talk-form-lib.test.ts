import { describe, expect, it } from "vitest";
import {
  FORM_STEPS,
  TOKEN_MAX_AGE_MS,
  failureText,
  firstWord,
  retryMinutes,
  stepError,
  tokenWaitMs,
  validStep,
} from "../lib/form";
import { CONTACT_TOKEN_MIN_AGE_MS } from "../lib/contact-crypto";

describe("Let's Talk form helpers", () => {
  it("[MSG-072] the three steps: questions, placeholders and the Next names", () => {
    expect(FORM_STEPS.map((s) => [s.question, s.placeholder])).toEqual([
      ["What's your name?", "Your name or team"],
      ["Where can I reach you?", "you@email.com"],
      ["What would you like to talk about?", "A project, a role, or just say hi…"],
    ]);
    expect(FORM_STEPS.map((s) => s.nextLabel)).toEqual([
      "Next: Where can I reach you?",
      "Next: What would you like to talk about?",
      "Send message",
    ]);
  });

  it("[MSG-072] each step validates with the shared schema and shows the drawn messages", () => {
    expect(stepError(1, { name: "  ", email: "", body: "" })).toBe("Please tell me your name.");
    expect(stepError(1, { name: "Alex", email: "", body: "" })).toBeNull();
    expect(stepError(2, { name: "Alex", email: "alex@rivera", body: "" })).toBe(
      "Please enter a valid email address, like you@email.com.",
    );
    expect(stepError(3, { name: "Alex", email: "a@b.co", body: "" })).toBe(
      "Please write a short message.",
    );
    expect(stepError(3, { name: "Alex", email: "a@b.co", body: "x".repeat(2001) })).toBe(
      "Keep it under 2,000 characters.",
    );
    expect(validStep(2, { name: "Alex", email: "a@b.co", body: "" })).toBe(true);
  });

  it("[MSG-073] the success title takes the first word of the name; the token is refetched after 90 minutes", () => {
    expect(firstWord("  Alex Rivera ")).toBe("Alex");
    expect(firstWord("আলেক্স রিভেরা")).toBe("আলেক্স");
    expect(TOKEN_MAX_AGE_MS).toBe(90 * 60 * 1000);
  });

  it("[MSG-073] the refusal copy: rate limited and site busy in minutes, closed, and the failure with the email link", () => {
    expect(retryMinutes("90")).toBe(2);
    expect(retryMinutes(null)).toBe(1);
    expect(failureText({ kind: "rate_limited", minutes: 3 })).toBe(
      "Too many messages from this connection. Please try again in 3 minutes.",
    );
    expect(failureText({ kind: "rate_limited", minutes: 1 })).toBe(
      "Too many messages from this connection. Please try again in 1 minute.",
    );
    expect(failureText({ kind: "site_busy", minutes: 5 })).toBe(
      "Lots of messages are arriving right now. Please try again in 5 minutes.",
    );
    expect(failureText({ kind: "site_busy", minutes: 5 })).not.toMatch(/connection/);
    expect(failureText({ kind: "form_closed" })).toBe("The form is closed right now.");
    expect(failureText({ kind: "failed" })).toBe("Couldn't send your message. Please try again.");
  });

  it("[MSG-073] waits until a fresh token is old enough for the server before sending (a retry or a quick visitor)", () => {
    expect(tokenWaitMs(1_000, 1_000)).toBe(CONTACT_TOKEN_MIN_AGE_MS + 100);
    expect(tokenWaitMs(1_000, 2_500)).toBe(CONTACT_TOKEN_MIN_AGE_MS + 100 - 1_500);
    expect(tokenWaitMs(1_000, 1_000 + CONTACT_TOKEN_MIN_AGE_MS + 100)).toBe(0);
    expect(tokenWaitMs(1_000, 60_000)).toBe(0);
  });

  it("[MSG-073] the failure copy ends without its period when the email follows", () => {
    expect(failureText({ kind: "failed" }, { email: true })).toBe(
      "Couldn't send your message. Please try again",
    );
    expect(failureText({ kind: "form_closed" }, { email: true })).toBe(
      "The form is closed right now.",
    );
  });
});
