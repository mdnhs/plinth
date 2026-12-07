// Helpers of the blog admin specs (e2e/admin/blog*.spec.ts): sign-in, the fictional storage, the upload mocks.
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { totp, type TestOwner } from "../../src/features/auth/testing/owner";
import type { Db } from "../../src/server/db/client";
import { siteSettings } from "../../src/server/db/schema";
import { prodOrigin } from "./servers";

/** The fictional storage's public base, answered by `serveMedia`. */
export const MEDIA_BASE = "https://e2e-media.example.test";

const ip = () => `10.98.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

export async function setStorage(db: Db, storage: "none" | "configured") {
  await db
    .update(siteSettings)
    .set(
      storage === "configured"
        ? {
            storageAccountId: "e2e-account",
            storageBucket: "e2e-bucket",
            storageAccessKeyId: "e2e-key",
            storagePublicBaseUrl: MEDIA_BASE,
          }
        : {
            storageAccountId: null,
            storageBucket: null,
            storageAccessKeyId: null,
            storagePublicBaseUrl: null,
          },
    )
    .where(eq(siteSettings.id, 1));
}

export async function signIn(context: BrowserContext, owner: TestOwner) {
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  await context.request.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: owner.email, password: owner.password },
  });
  await context.request.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
    headers,
    data: { code: totp(owner.secret) },
  });
}

let webp: Buffer | undefined;
async function mediaWebp() {
  webp ??= await sharp({
    create: {
      width: 960,
      height: 540,
      channels: 4,
      background: { r: 228, g: 228, b: 231, alpha: 1 },
    },
  })
    .webp()
    .toBuffer();
  return webp;
}

/** Every object of the fictional storage answers one flat WebP (public media URLs must be https). */
export async function serveMedia(page: Page) {
  const body = await mediaWebp();
  await page.route(`${MEDIA_BASE}/**`, (route) =>
    route.fulfill({ body, contentType: "image/webp" }),
  );
}

export type UploadLog = { presign: unknown[]; process: { kind: string; key: string }[] };

let uploadCount = 0;

/**
 * The browser side of an upload (BLG-013, BLG-037): presign, PUT and the process route are answered here, so the
 * editor's flow runs without a real bucket (the route itself is proven by the BLG-013 DB tests).
 */
export async function mockUploads(page: Page, kinds: { width?: number } = {}): Promise<UploadLog> {
  const log: UploadLog = { presign: [], process: [] };
  await page.route("**/api/admin/storage/presign", async (route) => {
    log.presign.push(route.request().postDataJSON());
    uploadCount += 1;
    const id = `e2e00000-0000-4000-8000-${String(uploadCount).padStart(12, "0")}`;
    await route.fulfill({
      json: {
        key: `uploads/2026/${id}.png`,
        url: `${prodOrigin}/e2e-put/${id}`,
        headers: { "content-type": "image/png" },
      },
    });
  });
  await page.route("**/e2e-put/**", (route) => route.fulfill({ status: 200, body: "" }));
  await page.route("**/api/admin/blog/media/process", async (route) => {
    const body = route.request().postDataJSON() as { kind: string; key: string };
    log.process.push(body);
    const base = body.key.replace(/\.png$/, "");
    const width = kinds.width ?? 1600;
    const variants =
      body.kind === "og"
        ? [{ key: `${base}-og.webp`, width: 1200, height: 630 }]
        : [480, 960, 1600].map((w) => ({
            key: `${base}-w${w}.webp`,
            width: w,
            height: Math.round((w * 9) / 16),
          }));
    await route.fulfill({
      json: {
        kind: body.kind,
        key: variants.at(-1)!.key,
        variants,
        width,
        height: Math.round((width * 9) / 16),
      },
    });
  });
  return log;
}

/** A small PNG file for the file inputs. */
export async function pngFile(name = "cover.png") {
  const buffer = await sharp({
    create: { width: 1600, height: 900, channels: 3, background: { r: 30, g: 64, b: 175 } },
  })
    .png()
    .toBuffer();
  return { name, mimeType: "image/png", buffer };
}

export async function openAdmin(
  browser: Browser,
  owner: TestOwner,
  path: string,
  viewport = { width: 1440, height: 900 },
) {
  const context = await browser.newContext({ viewport });
  await signIn(context, owner);
  const page = await context.newPage();
  await serveMedia(page);
  await page.goto(`${prodOrigin}${path}`);
  return { context, page };
}

/** No horizontal overflow of the document or the shell's scroll container. */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}
