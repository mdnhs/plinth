import type { NextConfig } from "next";
import { getEnv } from "./src/server/env";
import { nextConfigHeaders } from "./src/server/security-headers";

// Fail fast at build and dev start if any of the four variables is missing or invalid.
getEnv();

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  // CSP and security headers on every response, noindex on admin/API/dev (SEO-007, SEO-008).
  async headers() {
    return nextConfigHeaders();
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
