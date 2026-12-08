import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LetsTalkForm } from "../components/public/lets-talk-form";
import { MESSAGE_ERRORS } from "../schemas/messages";

type Answer = { status: number; body?: unknown };

let answers: Answer[] = [];
let posts: string[] = [];
let urls: UrlUpdateEvent[] = [];

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body ?? {}), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  answers = [];
  posts = [];
  urls = [];
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/contact/token") return json(200, { token: `t${Math.random()}` });
      posts.push(String(init?.body ?? ""));
      const next = answers.shift() ?? { status: 201, body: { ok: true } };
      return json(next.status, next.body);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function renderForm(search = "") {
  return render(
    <NuqsTestingAdapter searchParams={search} onUrlUpdate={(e) => urls.push(e)} hasMemory>
      <LetsTalkForm source="section" email="owner@example.test" />
    </NuqsTestingAdapter>,
  );
}

const field = () => screen.getByLabelText(/Step \d of 3/) as HTMLInputElement;
const next = () => screen.getByRole("button", { name: /Next|Send message/ });

async function toStep3(body = "Hello there.") {
  fireEvent.focus(field());
  fireEvent.change(field(), { target: { value: "Sample Visitor" } });
  fireEvent.click(next());
  await waitFor(() => expect(field()).toHaveAttribute("name", "email"));
  fireEvent.change(field(), { target: { value: "visitor@example.com" } });
  fireEvent.click(next());
  await waitFor(() => expect(field()).toHaveAttribute("name", "body"));
  fireEvent.change(field(), { target: { value: body } });
}

async function send() {
  fireEvent.click(next());
  await act(async () => {
    await vi.advanceTimersByTimeAsync(3_500);
  });
}

describe("LetsTalkForm", () => {
  it("[MSG-074] the in-form Back goes back in history, so the browser Back afterwards leaves the form one step further back", async () => {
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    renderForm();
    await toStep3();
    const before = urls.length;
    fireEvent.click(screen.getByRole("button", { name: /Back/ }));
    expect(back).toHaveBeenCalledTimes(1);
    // No new history entry is pushed by Back.
    expect(urls.slice(before).filter((u) => u.options.history === "push")).toHaveLength(0);
  });

  it("[MSG-074] a sent message clears ?step with replace", async () => {
    renderForm();
    await toStep3();
    await send();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /message sent/ })).toBeVisible(),
    );
    const last = urls.at(-1)!;
    expect(last.searchParams.get("step")).toBeNull();
    expect(last.options.history).toBe("replace");
  });

  it("[MSG-073] a server failure clears as soon as the visitor edits step 3", async () => {
    answers = [{ status: 500 }];
    renderForm();
    await toStep3();
    await send();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Couldn't send"));
    fireEvent.change(field(), { target: { value: "Hello there, again." } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("[MSG-073] 413 and validation_failed answer the field's message, never the retry copy", async () => {
    answers = [
      { status: 413, body: { error: { code: "payload_too_large" } } },
      {
        status: 400,
        body: {
          error: {
            code: "validation_failed",
            issues: [{ path: ["body"], message: MESSAGE_ERRORS.bodyTooManyLines }],
          },
        },
      },
    ];
    renderForm();
    await toStep3();
    await send();
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(MESSAGE_ERRORS.bodyTooLong),
    );
    await send();
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(MESSAGE_ERRORS.bodyTooManyLines),
    );
  });

  it("[MSG-073] a body over the 8 KB request cap (2,000 four-byte code points) is refused before posting", async () => {
    renderForm();
    await toStep3("😀".repeat(2_000));
    await send();
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(MESSAGE_ERRORS.bodyTooLong),
    );
    expect(posts).toHaveLength(0);
  });
});
