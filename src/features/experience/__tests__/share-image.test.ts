import { describe, expect, it, vi } from "vitest";
import { fetchShareImage, SHARE_IMAGE_MAX_BYTES } from "../server/share-image";

const ok = (body: Uint8Array, type = "image/webp", headers: Record<string, string> = {}) =>
  new Response(body as BodyInit, { headers: { "content-type": type, ...headers } });

describe("uploaded share image fetch (detail OG image)", () => {
  it("[EXP-075] returns the uploaded image's bytes and its image type", async () => {
    const fetcher = vi.fn(async () => ok(new Uint8Array([1, 2, 3]), "image/png"));
    expect(await fetchShareImage("https://media.example/og.png", { fetch: fetcher })).toEqual({
      type: "image/png",
      body: new Uint8Array([1, 2, 3]),
    });
  });

  it("[EXP-075] a slow, oversized, failed or non-image answer falls back to the generated card (null)", async () => {
    const hanging = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) =>
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))),
        ),
    );
    const started = Date.now();
    expect(
      await fetchShareImage("https://m.example/a", { fetch: hanging, timeoutMs: 50 }),
    ).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);

    const declaredHuge = vi.fn(async () =>
      ok(new Uint8Array([1]), "image/webp", {
        "content-length": String(SHARE_IMAGE_MAX_BYTES + 1),
      }),
    );
    expect(await fetchShareImage("https://m.example/b", { fetch: declaredHuge })).toBeNull();

    const actuallyHuge = vi.fn(async () => ok(new Uint8Array(SHARE_IMAGE_MAX_BYTES + 1)));
    expect(await fetchShareImage("https://m.example/c", { fetch: actuallyHuge })).toBeNull();

    const notFound = vi.fn(async () => new Response("no", { status: 404 }));
    expect(await fetchShareImage("https://m.example/d", { fetch: notFound })).toBeNull();

    const html = vi.fn(async () => ok(new Uint8Array([60]), "text/html"));
    expect(await fetchShareImage("https://m.example/e", { fetch: html })).toBeNull();
  });
});
