import type { ReactNode } from "react";

/**
 * Centered 400px auth card matching Figma Admin Sign-in (`101:4708`) and 2-step (`101:4765`):
 * `rounded-2xl` (16), `1px border`, `bg-background`, `p-space-8` (32), `gap-space-5` (20), `shadow-md`.
 */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-app-background p-space-4">
      <section
        data-slot="auth-card"
        className="flex w-[400px] max-w-full flex-col gap-space-5 rounded-2xl border border-border bg-background p-space-8 shadow-md"
      >
        {children}
      </section>
    </div>
  );
}

