import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ isProduction: false }));

vi.mock("@/server/env", () => ({
  get isProduction() {
    return state.isProduction;
  },
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  }),
}));

import { notFound } from "next/navigation";
import ComponentsGallery from "./page";
import { createRegistry, galleryEntries } from "./entries";

describe("component gallery route", () => {
  beforeEach(() => {
    vi.mocked(notFound).mockClear();
  });

  it("[DSN-009] calls notFound() when isProduction is true", () => {
    state.isProduction = true;
    expect(() => ComponentsGallery()).toThrow("404");
    expect(notFound).toHaveBeenCalledTimes(1);
  });

  it("[DSN-009] outside production renders one titled section per registered entry", () => {
    state.isProduction = false;
    render(ComponentsGallery());
    expect(notFound).not.toHaveBeenCalled();
    const names = galleryEntries().map((e) => e.name);
    expect(names).toEqual(expect.arrayContaining(["typography", "scales", "icons", "calibration"]));
    for (const entry of galleryEntries()) {
      const section = document.querySelector(`section#${entry.name}`) as HTMLElement | null;
      expect(section, entry.name).not.toBeNull();
      expect(within(section!).getAllByRole("heading", { level: 2 })[0]?.textContent).toBe(
        entry.title,
      );
    }
    expect(screen.getByRole("navigation", { name: "Gallery entries" })).toBeTruthy();
  });
});

describe("gallery registry", () => {
  it("[DSN-009] registerEntry keeps order, derives a title and rejects duplicates or bad ids", () => {
    const registry = createRegistry();
    registry.registerEntry("text-field", "a");
    registry.registerEntry("button", "b", "Primary button");
    expect(registry.entries().map((e) => [e.name, e.title])).toEqual([
      ["text-field", "Text field"],
      ["button", "Primary button"],
    ]);
    expect(() => registry.registerEntry("button", "c")).toThrow(/already registered/);
    expect(() => registry.registerEntry("Bad Name", "d")).toThrow(/id/);
  });
});
