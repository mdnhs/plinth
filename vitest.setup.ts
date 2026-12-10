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

// jsdom has no IntersectionObserver; motion's `whileInView`/`inView` need one. This stub never reports a
// visible entry, so reveal animations stay at their start state in unit tests.
if (typeof globalThis.IntersectionObserver === "undefined") {
  globalThis.IntersectionObserver = class {
    readonly root = null;
    readonly rootMargin = "";
    readonly thresholds = [];
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  } as unknown as typeof IntersectionObserver;
}
