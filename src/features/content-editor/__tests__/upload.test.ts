import { describe, expect, it, vi } from "vitest";
import {
  formatSizeLimit,
  precheckImage,
  uploadImage,
  type UploadDeps,
  type UploadRule,
} from "../lib/upload";

const RULE: UploadRule = { maxBytes: 1024 * 1024, typeMessage: "Use a JPG, PNG or WebP image" };
const TARGET = { rule: RULE, processUrl: "/api/admin/things/media/process", kind: "photo" };
const file = (size: number, type = "image/jpeg", name = "a.jpg") =>
  new File([new Uint8Array(size)], name, { type });

type Answer = { ok: boolean; [key: string]: unknown };

function fetcherWith(process: Answer) {
  const calls: { url: string; json: unknown }[] = [];
  const fetcher = vi.fn(async (url: string, init?: { json?: unknown }) => {
    calls.push({ url, json: init?.json });
    if (url.endsWith("/presign"))
      return {
        ok: true,
        status: 200,
        data: { key: "uploads/2026/x.jpg", url: "https://r2.example/put", headers: { a: "b" } },
      };
    return process;
  });
  return { fetcher: fetcher as unknown as UploadDeps["fetcher"], calls };
}

const processed = {
  ok: true,
  status: 200,
  data: { key: "uploads/2026/x-w1600.webp", variants: [], width: 1600, height: 1000 },
};

describe("content editor uploads", () => {
  it("[CED-006] checks type and size in the browser before anything is sent", () => {
    expect(formatSizeLimit(5 * 1024 * 1024)).toBe("5 MB");
    expect(precheckImage(file(10), RULE)).toBeNull();
    expect(precheckImage(file(10, "image/gif", "a.gif"), RULE)).toEqual({
      kind: "invalid_type",
      message: "Use a JPG, PNG or WebP image",
    });
    expect(precheckImage(file(2 * 1024 * 1024), RULE)).toEqual({
      kind: "too_large",
      message: "Max 1 MB — try a smaller file",
    });
    // An SVG passes only a rule that rasterises it (logos).
    const svg = file(10, "image/svg+xml", "logo.svg");
    expect(precheckImage(svg, RULE)?.kind).toBe("invalid_type");
    expect(precheckImage(svg, { ...RULE, svg: true })).toBeNull();
  });

  it("[CED-007] presigns, PUTs with progress and processes through the feature's route", async () => {
    const { fetcher, calls } = fetcherWith(processed);
    const put = vi.fn(
      async (_u: string, _h: Record<string, string>, _b: Blob, on: (r: number) => void) => {
        on(0.5);
        return 200;
      },
    );
    const progress: number[] = [];
    const result = await uploadImage(file(10), TARGET, (r) => progress.push(r), {
      fetcher,
      put,
    });
    expect(result).toEqual({ ok: true, image: processed.data });
    expect(calls).toEqual([
      { url: "/api/admin/storage/presign", json: { contentType: "image/jpeg", size: 10 } },
      { url: TARGET.processUrl, json: { key: "uploads/2026/x.jpg", kind: "photo" } },
    ]);
    expect(put.mock.calls[0]![0]).toBe("https://r2.example/put");
    expect(progress).toEqual([0.5, 1]);
  });

  it("[CED-007] maps refused uploads: precheck, storage not configured, invalid media, storage PUT failure", async () => {
    const neverFetch = vi.fn() as unknown as UploadDeps["fetcher"];
    expect(
      await uploadImage(file(2 * 1024 * 1024), TARGET, () => {}, { fetcher: neverFetch }),
    ).toMatchObject({
      ok: false,
      kind: "too_large",
    });
    expect(neverFetch).not.toHaveBeenCalled();

    const storage = fetcherWith({
      ok: false,
      kind: "error",
      status: 409,
      code: "storage_not_configured",
      message: "x",
    });
    expect(
      await uploadImage(file(10), TARGET, () => {}, { ...storage, put: async () => 200 }),
    ).toEqual({
      ok: false,
      kind: "storage_not_configured",
      message: "Storage isn't configured yet.",
    });

    const invalid = fetcherWith({
      ok: false,
      kind: "error",
      status: 400,
      code: "invalid_media",
      message: "Use an image at least 1600 px wide",
    });
    expect(
      await uploadImage(file(10), TARGET, () => {}, { ...invalid, put: async () => 200 }),
    ).toEqual({ ok: false, kind: "invalid_type", message: "Use an image at least 1600 px wide" });

    const refused = fetcherWith(processed);
    expect(
      await uploadImage(file(10), TARGET, () => {}, { ...refused, put: async () => 403 }),
    ).toEqual({
      ok: false,
      kind: "failed",
      message: "Upload failed · storage refused the file (403)",
    });
    expect(
      await uploadImage(file(10), TARGET, () => {}, {
        ...refused,
        put: async () => {
          throw new Error("network");
        },
      }),
    ).toEqual({
      ok: false,
      kind: "failed",
      message: "Upload failed · check your connection or the bucket CORS rule",
    });
  });
});
