// client: the nuqs adapter holds the router-bound URL state for client islands (the gallery lightbox's ?photo=).
"use client";

import { NuqsAdapter } from "nuqs/adapters/next/app";
import type { ReactNode } from "react";

/** URL query state (nuqs) for the public site's client islands; renders only its children. */
export function UrlStateProvider({ children }: { children: ReactNode }) {
  return <NuqsAdapter>{children}</NuqsAdapter>;
}
