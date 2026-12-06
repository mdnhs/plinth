import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Options = { anchors?: boolean; prevent?: (node: Element) => boolean };
const instances: { options: Options; destroy: ReturnType<typeof vi.fn> }[] = [];

vi.mock("lenis", () => ({
  default: class {
    options: Options;
    destroy = vi.fn();
    raf = vi.fn();
    constructor(options: Options) {
      this.options = options;
      instances.push(this);
    }
  },
}));

const { SmoothScroll } = await import("./smooth-scroll");

let reduce = false;
let onChange: (() => void) | null = null;

beforeEach(() => {
  instances.length = 0;
  reduce = false;
  onChange = null;
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      get matches() {
        return reduce;
      },
      addEventListener: (_: string, fn: () => void) => (onChange = fn),
      removeEventListener: () => (onChange = null),
    })),
  );
});

afterEach(() => vi.unstubAllGlobals());

describe("SmoothScroll", () => {
  it("[DSN-114] smooths scrolling with Lenis (anchors on) and destroys it on unmount", () => {
    const { unmount } = render(<SmoothScroll />);
    expect(instances).toHaveLength(1);
    expect(instances[0]!.options.anchors).toBe(true);
    unmount();
    expect(instances[0]!.destroy).toHaveBeenCalled();
  });

  it("[DSN-114] is off while the visitor prefers reduced motion, and follows a change of that setting", () => {
    reduce = true;
    render(<SmoothScroll />);
    expect(instances).toHaveLength(0);
    reduce = false;
    onChange!();
    expect(instances).toHaveLength(1);
    reduce = true;
    onChange!();
    expect(instances[0]!.destroy).toHaveBeenCalled();
  });

  it("[DSN-114] dialogs, scroll-locked areas and [data-lenis-prevent] keep native scrolling", () => {
    render(<SmoothScroll />);
    const prevent = instances[0]!.options.prevent!;
    document.body.innerHTML = `
      <div role="dialog"><p id="in-dialog"></p></div>
      <div data-lenis-prevent><p id="in-panel"></p></div>
      <div data-scroll-locked><p id="in-locked"></p></div>
      <main><p id="page"></p></main>`;
    const node = (id: string) => document.getElementById(id)!;
    expect(prevent(node("in-dialog"))).toBe(true);
    expect(prevent(node("in-panel"))).toBe(true);
    expect(prevent(node("in-locked"))).toBe(true);
    expect(prevent(node("page"))).toBe(false);
  });
});
