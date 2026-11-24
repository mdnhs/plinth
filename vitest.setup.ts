import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import * as axeMatchers from "vitest-axe/matchers";
import { afterEach, expect } from "vitest";

expect.extend(axeMatchers);
afterEach(() => cleanup());

// jsdom has no ResizeObserver; Radix Popper measures the tooltip arrow with one. Layout is not tested in
// jsdom (the e2e specs measure it), so a no-op observer is enough.
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
