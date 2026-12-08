import { act, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useKeyboardInset } from "./use-keyboard-inset";

function Docked() {
  const ref = useRef<HTMLDivElement>(null);
  useKeyboardInset(ref);
  return <div ref={ref} data-testid="docked" />;
}

describe("useKeyboardInset", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(window, "visualViewport");
  });

  it("[MSG-066] an overlaying keyboard (the visual viewport shrinks, innerHeight stays) lifts the element by its height; a pinch zoom keeps the last inset", async () => {
    const vv = Object.assign(new EventTarget(), { height: 844, offsetTop: 0, scale: 1 });
    // jsdom has no visual viewport: the page gets a controllable stand-in.
    Object.defineProperty(window, "visualViewport", { configurable: true, get: () => vv });
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(844);
    // A frame runs after the current task, as in the browser.
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      queueMicrotask(() => cb(0));
      return 1;
    });
    const { getByTestId } = render(<Docked />);
    const el = getByTestId("docked");
    expect(el.style.getPropertyValue("--keyboard-inset")).toBe("0px");
    await act(async () => {
      Object.assign(vv, { height: 544 });
      vv.dispatchEvent(new Event("resize"));
    });
    expect(el.style.getPropertyValue("--keyboard-inset")).toBe("300px");
    expect(el.dataset.keyboard).toBe("open");
    await act(async () => {
      Object.assign(vv, { height: 400, scale: 1.5 });
      vv.dispatchEvent(new Event("resize"));
    });
    expect(el.style.getPropertyValue("--keyboard-inset")).toBe("300px");
    await act(async () => {
      Object.assign(vv, { height: 844, scale: 1 });
      vv.dispatchEvent(new Event("resize"));
    });
    expect(el.style.getPropertyValue("--keyboard-inset")).toBe("0px");
    expect(el.dataset.keyboard).toBeUndefined();
  });
});
