import { render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getClearance } from "./toast-store";
import { useToastClearance } from "./use-toast-clearance";

function Bar({ docked }: { docked?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useToastClearance(ref, docked ? { docked: true } : undefined);
  return <div ref={ref} data-testid="bar" />;
}

describe("useToastClearance", () => {
  afterEach(() => vi.restoreAllMocks());

  it("[MSG-067] a docked bar in the page flow (the mobile tab bar) also lifts the toasts above it", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: window.innerHeight - 67,
      bottom: window.innerHeight,
      left: 0,
      right: 390,
      width: 390,
      height: 67,
      x: 0,
      y: window.innerHeight - 67,
      toJSON: () => ({}),
    });
    const flow = render(<Bar />);
    expect(getClearance()).toBe(0);
    flow.unmount();
    const docked = render(<Bar docked />);
    expect(getClearance()).toBe(67 + 16);
    docked.unmount();
    expect(getClearance()).toBe(0);
  });
});
