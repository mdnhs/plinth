// client: mounts the shared TooltipProvider and Toaster once inside the admin root layout
"use client";

import type { ReactNode } from "react";
import { Toaster } from "@/shared/ui/toast";
import { TooltipProvider } from "@/shared/ui/tooltip";

/** Client boundary for admin-wide UI providers (ADM-060). */
export function AdminProviders({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider>
      {children}
      <Toaster />
    </TooltipProvider>
  );
}

