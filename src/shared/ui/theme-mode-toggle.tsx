// client: flips the `dark` class on <html> and writes the mode cookie, which needs the DOM.
"use client";

import { useSyncExternalStore, type MouseEvent } from "react";
import { themeCookies } from "@/shared/lib/theme";
import { Button } from "@/shared/ui/button";

const YEAR = 60 * 60 * 24 * 365;

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
}

const isDark = () => document.documentElement.classList.contains("dark");

/**
 * Light / dark switch for the public navbar. Only the mode changes: the accent (preset or custom colour) stays,
 * and the choice is remembered in the `plinth-mode` cookie like the admin override.
 */
export function ThemeModeToggle() {
  // The server snapshot is null: the icon settles once the client has read <html>.
  const dark = useSyncExternalStore(subscribe, isDark, () => null);

  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const next = !isDark();
    const apply = () => {
      document.documentElement.classList.toggle("dark", next);
      document.cookie = `${themeCookies.mode}=${next ? "dark" : "light"}; path=/; max-age=${YEAR}; SameSite=Lax`;
    };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || typeof document.startViewTransition !== "function") {
      apply();
      return;
    }
    // The new mode grows as a circle from the middle of the button to the farthest page corner.
    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const transition = document.startViewTransition(apply);
    void transition.ready.then(() =>
      document.documentElement.animate(
        {
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`],
        },
        {
          duration: 750,
          easing: "cubic-bezier(0.65, 0, 0.35, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      ),
    );
  }

  // Same Outline button as Resume, icon only; the aria-label names the mode a click switches to.
  return (
    <Button
      variant="outline"
      data-slot="theme-mode-toggle"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggle}
      leadingIcon={dark ? "sun-03" : "moon-02"}
      className="size-10 p-0"
    />
  );
}
