import type { ReactNode } from "react";

/**
 * Auth page frame of Figma Admin Sign-in (`101:4707`) and 2-step code (`101:4764`): the `app-background` page with
 * the card and, on sign-in only, the footnote stacked and centred (gap 24). The card (`101:4708`, `101:4765`) is 400
 * wide: 1px `border`, `background`, radius 16 (`rounded-2xl`), padding 32, column gap 20, Shadow/md. The footnote
 * (`101:4763`) is Caption `muted-foreground`.
 */
export function AuthCard({ children, footnote }: { children: ReactNode; footnote?: ReactNode }) {
  return (
    <div
      data-slot="auth-page"
      className="flex min-h-dvh flex-col items-center justify-center gap-space-6 bg-app-background p-space-4"
    >
      <section
        data-slot="auth-card"
        className="flex w-[400px] max-w-full flex-col gap-space-5 rounded-2xl border border-border bg-background p-space-8 shadow-md"
      >
        {children}
      </section>
      {footnote ? (
        <p
          data-slot="auth-footnote"
          className="text-center text-caption leading-4 text-muted-foreground"
        >
          {footnote}
        </p>
      ) : null}
    </div>
  );
}
