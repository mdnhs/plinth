// client: mounts the nuqs URL-state adapter, the shared TooltipProvider and Toaster once inside the admin root layout
"use client";

import { NuqsAdapter } from "nuqs/adapters/next/app";
import type { ReactNode } from "react";
import { Toaster } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";

/** Client boundary for admin-wide UI providers (ADM-060); nuqs keeps list filters in the URL (EXP-030). */
export function AdminProviders({ children }: { children: ReactNode }) {
  return (
    <NuqsAdapter>
      <TooltipProvider>
        {children}
        <Toaster />
      </TooltipProvider>
    </NuqsAdapter>
  );
}
