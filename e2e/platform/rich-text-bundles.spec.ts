import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type TestInfo } from "@playwright/test";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import {
  clearPublicExperience,
  figmaRoles,
  openFixture,
  seedPublicExperience,
  type PublicFixture,
} from "../support/experience-public";
import { e2eTestDatabaseUrl } from "../support/test-db";

// RTE-010: the Tiptap editor is loaded lazily (next/dynamic, ssr: false) and only where it is rendered, so no
// public page ships editor code. Runs against the production server, once (desktop-1440).
const onlyOnce = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "production bundle check runs once");

// The public routes built so far: home, the Experience list and a detail page (published roles are seeded).
// /about, /privacy and /terms are checked the same way in e2e/pages/legal.spec.ts `[PGS-113]` (they need the pages fixture).
const PUBLIC_ROUTES = ["/", "/experience", "/experience/kestrel-labs"];

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

test.beforeAll(async ({ playwright }, testInfo) => {
  if (testInfo.project.name !== "desktop-1440") return;
  await dbLock.acquire();
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
  await seedPublicExperience(fx, figmaRoles("detail"));
});
test.afterAll(async () => {
  if (fx) {
    await clearPublicExperience(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});

// prosemirror-view writes this class name on a focused editor; Tiptap and ProseMirror code carries it.
const EDITOR_MARKER = "ProseMirror-focused";
const CHUNK = /\/_next\/static\/chunks\/[^"'\\\s)]+\.js/g;

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (entry.name.endsWith(".js")) yield path;
  }
}

test("[RTE-010] the build contains the editor chunk (control for the check below)", async ({}, testInfo) => {
  onlyOnce(testInfo);
  const withEditor = [...walk(".next/static/chunks")].filter((f) =>
    readFileSync(f, "utf8").includes(EDITOR_MARKER),
  );
  expect(withEditor.length).toBeGreaterThan(0);
});

for (const route of PUBLIC_ROUTES) {
  test(`[RTE-010] no Tiptap code is in the JavaScript of ${route}`, async ({
    request,
  }, testInfo) => {
    onlyOnce(testInfo);
    test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
    const res = await request.get(route);
    expect(res.status()).toBe(200);
    const html = await res.text();
    const chunks = [...new Set(html.match(CHUNK) ?? [])];
    expect(chunks.length).toBeGreaterThan(0);
    for (const chunk of chunks) {
      const body = await (await request.get(chunk)).text();
      expect(body.includes(EDITOR_MARKER), chunk).toBe(false);
      expect(/@tiptap|prosemirror-(view|state|model)/.test(body), chunk).toBe(false);
    }
  });
}
