import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isProduction } from "@/server/env";
import { ThemeSwitcher } from "@/shared/ui/theme-switcher";
import { galleryEntries } from "./entries";
import { GalleryHydrated } from "./gallery-hydrated";

// No title: static metadata is prerendered even in production, and nothing of the gallery may ship.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** DSN-009: every registered component, variant and state; dev server only. */
export default function ComponentsGallery() {
  if (isProduction) notFound();
  const entries = galleryEntries();
  return (
    <main className="p-space-8 text-foreground">
      <header className="mb-space-8 flex flex-col gap-space-4">
        <h1 className="text-heading-h1">Component gallery</h1>
        <ThemeSwitcher />
        <nav aria-label="Gallery entries">
          <ul className="flex flex-wrap gap-space-4">
            {entries.map((entry) => (
              <li key={entry.name}>
                <a href={`#${entry.name}`} className="text-label-nav underline">
                  {entry.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      {entries.map((entry) => (
        <section
          key={entry.name}
          id={entry.name}
          aria-labelledby={`${entry.name}-title`}
          className="mb-space-12"
        >
          <h2 id={`${entry.name}-title`} className="mb-space-4 text-heading-h2">
            {entry.title}
          </h2>
          {entry.node}
        </section>
      ))}
      <GalleryHydrated />
    </main>
  );
}
