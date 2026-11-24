import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pickActive, scrollProgress, SPY_ROOT_MARGIN, useScrollSpy } from "./use-scroll-spy";

/* A controllable IntersectionObserver: tests decide which observed sections intersect the activation band. */
type Observer = {
  callback: IntersectionObserverCallback;
  options?: IntersectionObserverInit;
  targets: Set<Element>;
  disconnected: boolean;
};
let observers: Observer[] = [];

class MockIntersectionObserver {
  private o: Observer;
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.o = { callback, options, targets: new Set(), disconnected: false };
    observers.push(this.o);
  }
  observe(el: Element) {
    this.o.targets.add(el);
  }
  unobserve(el: Element) {
    this.o.targets.delete(el);
  }
  disconnect() {
    this.o.disconnected = true;
    this.o.targets.clear();
  }
  takeRecords() {
    return [];
  }
}

const intersect = (changes: Record<string, boolean>) => {
  const o = observers.at(-1)!;
  const entries = Object.entries(changes).map(
    ([id, isIntersecting]) =>
      ({
        target: document.getElementById(id)!,
        isIntersecting,
      }) as unknown as IntersectionObserverEntry,
  );
  act(() => o.callback(entries, o as unknown as IntersectionObserver));
};

const ids = ["experience", "projects", "github"];

function Probe({ list = ids }: { list?: string[] }) {
  const { activeId, progress } = useScrollSpy(list);
  return (
    <div>
      {ids.map((id) => (
        <section key={id} id={id} />
      ))}
      <output data-testid="active">{activeId}</output>
      <output data-testid="progress">{progress}</output>
    </div>
  );
}

const setScroll = (y: number, scrollHeight: number, innerHeight: number) => {
  Object.defineProperty(window, "scrollY", { configurable: true, value: y });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: innerHeight });
  Object.defineProperty(document.documentElement, "scrollHeight", {
    configurable: true,
    value: scrollHeight,
  });
};

beforeEach(() => {
  observers = [];
  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    cb(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  setScroll(0, 3000, 1000);
});
afterEach(() => vi.unstubAllGlobals());

describe("pickActive (the rule)", () => {
  it("[DSN-105] is the last section, in document order, that intersects the activation band", () => {
    expect(pickActive(ids, new Set(["experience", "projects"]), false, "")).toBe("projects");
    expect(pickActive(ids, new Set(["github", "experience"]), false, "")).toBe("github");
  });
  it("[DSN-105] keeps the previous section while none intersects (a gap between sections)", () => {
    expect(pickActive(ids, new Set(), false, "projects")).toBe("projects");
    expect(pickActive(ids, new Set(), false, "")).toBe("");
  });
  it("[DSN-105] is the last section when the page is scrolled to the bottom", () => {
    expect(pickActive(ids, new Set(["projects"]), true, "projects")).toBe("github");
  });
});

describe("scrollProgress", () => {
  it("[DSN-105] is scrollY over the scrollable range, clamped to 0..1", () => {
    expect(scrollProgress(0, 3000, 1000)).toBe(0);
    expect(scrollProgress(500, 3000, 1000)).toBe(0.25);
    expect(scrollProgress(2000, 3000, 1000)).toBe(1);
    expect(scrollProgress(2500, 3000, 1000)).toBe(1);
    expect(scrollProgress(-40, 3000, 1000)).toBe(0);
    expect(scrollProgress(0, 800, 1000)).toBe(0);
  });
});

describe("useScrollSpy", () => {
  it("[DSN-105] observes every section with the top-40% activation band", () => {
    render(<Probe />);
    const o = observers.at(-1)!;
    expect(o.options?.rootMargin).toBe(SPY_ROOT_MARGIN);
    expect(SPY_ROOT_MARGIN).toBe("0px 0px -60% 0px");
    expect([...o.targets].map((t) => t.id)).toEqual(ids);
  });

  it("[DSN-105] starts empty (SSR-safe initial state) and follows the band", () => {
    render(<Probe />);
    expect(screen.getByTestId("active").textContent).toBe("");
    intersect({ experience: true });
    expect(screen.getByTestId("active").textContent).toBe("experience");
    intersect({ projects: true });
    expect(screen.getByTestId("active").textContent).toBe("projects");
    intersect({ experience: false });
    expect(screen.getByTestId("active").textContent).toBe("projects");
    intersect({ projects: false });
    expect(screen.getByTestId("active").textContent).toBe("projects");
    intersect({ github: true });
    expect(screen.getByTestId("active").textContent).toBe("github");
    intersect({ github: false, experience: true });
    expect(screen.getByTestId("active").textContent).toBe("experience");
  });

  it("[DSN-105] reports page progress on scroll and the last section at the bottom", () => {
    render(<Probe />);
    act(() => {
      setScroll(1000, 3000, 1000);
      window.dispatchEvent(new Event("scroll"));
    });
    expect(screen.getByTestId("progress").textContent).toBe("0.5");
    act(() => {
      setScroll(2000, 3000, 1000);
      window.dispatchEvent(new Event("scroll"));
    });
    expect(screen.getByTestId("progress").textContent).toBe("1");
    expect(screen.getByTestId("active").textContent).toBe("github");
  });

  it("[DSN-105] disconnects the observer and removes its listeners on unmount", () => {
    const remove = vi.spyOn(window, "removeEventListener");
    const { unmount } = render(<Probe />);
    const o = observers.at(-1)!;
    unmount();
    expect(o.disconnected).toBe(true);
    expect(remove.mock.calls.map((c) => c[0])).toEqual(
      expect.arrayContaining(["scroll", "resize"]),
    );
  });

  it("[DSN-105] re-observes when the ids change, and skips ids that are not in the page", () => {
    const { rerender } = render(<Probe />);
    const first = observers.at(-1)!;
    rerender(<Probe list={["projects", "missing"]} />);
    expect(first.disconnected).toBe(true);
    expect([...observers.at(-1)!.targets].map((t) => t.id)).toEqual(["projects"]);
  });

  it("[DSN-105] does nothing without IntersectionObserver (old browsers) but still tracks progress", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    render(<Probe />);
    act(() => {
      setScroll(500, 3000, 1000);
      window.dispatchEvent(new Event("scroll"));
    });
    expect(screen.getByTestId("progress").textContent).toBe("0.25");
    expect(screen.getByTestId("active").textContent).toBe("");
  });
});
