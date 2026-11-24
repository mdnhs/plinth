// TODO(Task 6): temporary probe route; moves into the design-system gallery.
import { ThemeSwitcher } from "@/shared/ui/theme-switcher";

export default function ScalesProbe() {
  return (
    <main className="p-space-8">
      <ThemeSwitcher />
      <div
        data-probe="motion"
        className="size-10 bg-brand transition-colors duration-300 animate-pulse"
      />
      <div data-probe="space-4" className="p-space-4 bg-muted">
        x
      </div>
      <div data-probe="space-20" className="p-space-20 bg-muted">
        x
      </div>
      <div data-probe="rounded-xs" className="rounded-xs size-10 bg-muted" />
      <div data-probe="rounded-md" className="rounded-md size-10 bg-muted" />
      <div data-probe="rounded-lg" className="rounded-lg size-10 bg-muted" />
      <div data-probe="rounded-2xl" className="rounded-2xl size-10 bg-muted" />
      <div data-probe="rounded-3xl" className="rounded-3xl size-10 bg-muted" />
      <div data-probe="rounded-full" className="rounded-full size-10 bg-muted" />
      <div data-probe="shadow-xs" className="shadow-xs size-10 bg-card" />
      <div data-probe="shadow-sm" className="shadow-sm size-10 bg-card" />
      <div data-probe="shadow-md" className="shadow-md size-10 bg-card" />
      <div data-probe="shadow-lg" className="shadow-lg size-10 bg-card" />
      <div data-probe="shadow-sheet" className="shadow-sheet size-10 bg-card" />
      <div data-probe="shadow-top" className="shadow-top size-10 bg-card" />
      <div data-probe="ring-focus" className="ring-focus size-10" />
      <div data-probe="ring-focus-error" className="ring-focus-error size-10" />
    </main>
  );
}
