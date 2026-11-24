// TODO(Task 6): temporary route; replaced by the design-system gallery. Hide it in production there
// (src/server/env.ts has no isProduction yet, and process.env is banned outside that module).
// Class names are written out in full so Tailwind can detect them.
import { ThemeSwitcher } from "@/shared/ui/theme-switcher";

const styles = [
  ["display-404-desktop", "text-display-404-desktop"],
  ["display-404-tablet", "text-display-404-tablet"],
  ["display-404-mobile", "text-display-404-mobile"],
  ["display-wordmark-desktop", "text-display-wordmark-desktop"],
  ["display-wordmark-tablet", "text-display-wordmark-tablet"],
  ["display-wordmark-mobile", "text-display-wordmark-mobile"],
  ["display-email-desktop", "text-display-email-desktop"],
  ["display-email-tablet", "text-display-email-tablet"],
  ["display-email-mobile", "text-display-email-mobile"],
  ["display-initials-l", "text-display-initials-l"],
  ["display-initials-m", "text-display-initials-m"],
  ["display-initials-s", "text-display-initials-s"],
  ["heading-h1", "text-heading-h1"],
  ["heading-h2", "text-heading-h2"],
  ["heading-admin-page", "text-heading-admin-page"],
  ["heading-h3", "text-heading-h3"],
  ["heading-h4", "text-heading-h4"],
  ["body-large", "text-body-large"],
  ["body-default", "text-body-default"],
  ["body-small", "text-body-small"],
  ["label-default", "text-label-default"],
  ["label-strong", "text-label-strong"],
  ["label-nav", "text-label-nav"],
  ["label-small", "text-label-small"],
  ["label-xsmall", "text-label-xsmall"],
  ["label-badge", "text-label-badge"],
  ["label-group", "text-label-group"],
  ["label-badge-small", "text-label-badge-small"],
  ["caption", "text-caption"],
  ["mono-input", "text-mono-input"],
  ["mono-input-mobile", "text-mono-input-mobile"],
  ["mono-small", "text-mono-small"],
  ["mono-small-strong", "text-mono-small-strong"],
  ["mono-eyebrow", "text-mono-eyebrow"],
  ["mono-xsmall", "text-mono-xsmall"],
] as const;

export default function TypographyPage() {
  return (
    <main className="p-8">
      <ThemeSwitcher />
      {styles.map(([name, className]) => (
        <p key={name} data-style={name} className={`${className} mb-4`}>
          Plinth {name}
        </p>
      ))}
      <p data-probe="font-display" className="font-display">
        probe
      </p>
      <p data-probe="font-sans" className="font-sans">
        probe
      </p>
      <p data-probe="font-mono" className="font-mono">
        probe
      </p>
    </main>
  );
}
