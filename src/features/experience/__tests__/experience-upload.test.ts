import { describe, expect, it, vi } from "vitest";
import { RasterizeSvgError, type RasterizeSvgErrorCode } from "@/shared/lib/rasterize-svg";
import { uploadExperienceImage, type UploadDeps } from "../lib/upload";

const svg = () =>
  new File(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 2"/>'], "logo.svg", {
    type: "image/svg+xml",
  });
const png = (size = 100) => new File([new Uint8Array(size)], "logo.png", { type: "image/png" });

function okFetcher() {
  const calls: { url: string; json: unknown }[] = [];
  const fetcher = vi.fn(async (url: string, init?: { json?: unknown }) => {
    calls.push({ url, json: init?.json });
    if (url.endsWith("/presign")) {
      return {
        ok: true,
        status: 200,
        data: {
          key: "uploads/2026/x.png",
          url: "https://r2.example/put",
          headers: { "content-type": "image/png" },
        },
      };
    }
    return {
      ok: true,
      status: 200,
      data: {
        key: "uploads/2026/x-w256.webp",
        variants: [
          { key: "uploads/2026/x-w128.webp", width: 128, height: 128 },
          { key: "uploads/2026/x-w256.webp", width: 256, height: 256 },
        ],
        width: 1024,
        height: 512,
      },
    };
  });
  return { fetcher: fetcher as unknown as UploadDeps["fetcher"], calls };
}

describe("experience uploads", () => {
  it("[EXP-010] an SVG logo is rasterised to PNG before presigning; only the PNG is sent", async () => {
    const { fetcher, calls } = okFetcher();
    const rasterized = new File([new Uint8Array([137, 80, 78, 71])], "logo.png", {
      type: "image/png",
    });
    const rasterize = vi.fn(async () => rasterized);
    const put = vi.fn(async () => 200);
    const result = await uploadExperienceImage(svg(), "logo", () => {}, {
      fetcher,
      rasterize,
      put,
    });
    expect(rasterize).toHaveBeenCalledTimes(1);
    expect(calls[0]).toEqual({
      url: "/api/admin/storage/presign",
      json: { contentType: "image/png", size: 4 },
    });
    expect((put.mock.calls[0] as unknown[])[2]).toBe(rasterized);
    expect(calls[1]).toEqual({
      url: "/api/admin/experience/media/process",
      json: { key: "uploads/2026/x.png", kind: "logo" },
    });
    expect(result.ok && result.image.variants.map((v) => v.key)).toEqual([
      "uploads/2026/x-w128.webp",
      "uploads/2026/x-w256.webp",
    ]);
  });

  it("[EXP-010] every rasteriser error is returned with its message and nothing is sent", async () => {
    const codes: RasterizeSvgErrorCode[] = [
      "too_large",
      "not_an_image",
      "zero_size",
      "tainted_canvas",
      "timeout",
      "encode_failed",
    ];
    for (const code of codes) {
      const { fetcher, calls } = okFetcher();
      const rasterize = async () => {
        throw new RasterizeSvgError(code, `message for ${code}`);
      };
      const result = await uploadExperienceImage(svg(), "logo", () => {}, {
        fetcher,
        rasterize,
        put: async () => 200,
      });
      expect(result, code).toEqual({
        ok: false,
        kind: "svg",
        code,
        message: `message for ${code}`,
      });
      expect(calls, code).toHaveLength(0);
    }
  });

  it("[EXP-010] an SVG is refused for photos and share images", async () => {
    const { fetcher, calls } = okFetcher();
    for (const kind of ["photo", "og"] as const) {
      const result = await uploadExperienceImage(svg(), kind, () => {}, { fetcher });
      expect(result.ok ? null : result.kind, kind).toBe("invalid_type");
    }
    expect(calls).toHaveLength(0);
  });

  it("[EXP-038] a photo over 5 MB fails before upload with the Max 5 MB copy", async () => {
    const { fetcher, calls } = okFetcher();
    const big = png(5 * 1024 * 1024 + 1);
    const result = await uploadExperienceImage(
      new File([big], "big.jpg", { type: "image/jpeg" }),
      "photo",
      () => {},
      { fetcher },
    );
    expect(result).toEqual({
      ok: false,
      kind: "too_large",
      message: "Max 5 MB — try a smaller file",
    });
    expect(calls).toHaveLength(0);
  });

  it("[EXP-012] presign 409 storage_not_configured is reported as such", async () => {
    const fetcher = (async () => ({
      ok: false,
      kind: "error",
      status: 409,
      code: "storage_not_configured",
      message: "Storage is not configured",
    })) as unknown as UploadDeps["fetcher"];
    const result = await uploadExperienceImage(png(), "photo", () => {}, { fetcher });
    expect(result.ok ? null : result.kind).toBe("storage_not_configured");
  });

  it("[EXP-038] a network failure during PUT is a retryable failure", async () => {
    const { fetcher } = okFetcher();
    const put = async () => {
      throw new Error("network");
    };
    const result = await uploadExperienceImage(png(), "photo", () => {}, { fetcher, put });
    expect(result.ok ? null : result.kind).toBe("failed");
    // A blocked CORS preflight looks like a network error to the browser, so only this case names CORS.
    expect(result.ok ? null : result.message).toBe(
      "Upload failed · check your connection or the bucket CORS rule",
    );
  });

  it("[EXP-038] a storage answer other than 2xx is a failure that does not blame CORS", async () => {
    const { fetcher } = okFetcher();
    const result = await uploadExperienceImage(png(), "photo", () => {}, {
      fetcher,
      put: async () => 403,
    });
    expect(result.ok ? null : result.kind).toBe("failed");
    expect(result.ok ? null : result.message).toBe(
      "Upload failed · storage refused the file (403)",
    );
  });
});
