import type { NextConfig } from "next";
import { getEnv } from "./src/server/env";

// Fail fast at build and dev start if any of the four variables is missing or invalid.
getEnv();

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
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
