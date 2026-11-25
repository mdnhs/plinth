// Ports of the two servers Playwright starts (playwright.config.ts). E2E_PORT / E2E_DEV_PORT override them when
// 3100 / 3101 are taken by something else on the machine; they are test-runner settings, not app configuration.
const port = (raw: string | undefined, fallback: number) => {
  const value = Number(raw ?? fallback);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`invalid e2e port "${raw}"`);
  return value;
};

/** Production server (`pnpm build && pnpm start`), the viewport projects' baseURL. */
export const prodPort = port(process.env.E2E_PORT, 3100);
/** Dev server (`pnpm dev`), where the /dev/components gallery exists; the design-system project's baseURL. */
export const devPort = port(process.env.E2E_DEV_PORT, 3101);

export const prodOrigin = `http://localhost:${prodPort}`;
export const devOrigin = `http://localhost:${devPort}`;

/**
 * BETTER_AUTH_SECRET of the e2e production server only (it runs against the Neon test branch, never production
 * data). Fixed so the platform specs can create a test owner whose TOTP secret the server can decrypt.
 */
export const e2eAuthSecret = "e2e-only-secret-e2e-only-secret-e2e-only-secret";
