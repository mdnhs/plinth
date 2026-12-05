import { act, render } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { useReorderList } from "./use-reorder-list";

type Item = { id: string };
const items: Item[] = [{ id: "a" }, { id: "b" }, { id: "c" }];

/** A list of three 100px rows (a at y 0, b at 100, c at 200); the handle starts a pointer drag. */
function Harness({
  onCommit,
  disabled,
  onHandle,
}: {
  onCommit: (next: Item[], previous: Item[]) => void;
  disabled?: boolean;
  onHandle?: (started: boolean) => void;
}) {
  const [list, setList] = useState(items);
  const reorder = useReorderList({
    items: list,
    getId: (i) => i.id,
    getLabel: (i) => i.id,
    onPreview: setList,
    onCommit,
    disabled,
  });
  const { bindTouchArea } = reorder;
  return (
    <ol ref={bindTouchArea} data-testid="list">
      {list.map((item) => (
        <li
          key={item.id}
          data-testid="row"
          onPointerDown={(e) => reorder.onLongPressPointerDown(item.id, e)}
          onContextMenu={(e) => reorder.onContextMenu(e)}
          ref={(el) => {
            reorder.register(item.id)(el);
            if (el) {
              const top = items.findIndex((i) => i.id === item.id) * 100;
              el.getBoundingClientRect = () =>
                ({ left: 0, top, width: 100, height: 100 }) as DOMRect;
            }
          }}
        >
          <button
            type="button"
            aria-label={`Reorder ${item.id}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              const started = reorder.onHandlePointerDown(item.id, e);
              onHandle?.(started);
            }}
          >
            {item.id}
          </button>
        </li>
      ))}
    </ol>
  );
}

const order = (container: HTMLElement) =>
  [...container.querySelectorAll("[data-testid=row]")].map((el) => el.textContent);

function pointer(type: string, y = 0) {
  const event = new Event(type) as Event & { clientX: number; clientY: number };
  event.clientX = 50;
  event.clientY = y;
  window.dispatchEvent(event);
}

function startDrag(container: HTMLElement, id: string) {
  const handle = container.querySelector(`[aria-label="Reorder ${id}"]`)!;
  act(() => {
    handle.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
  });
}

function touchMove(target: Element) {
  const event = new Event("touchmove", { bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

function contextMenu(target: Element) {
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("useReorderList", () => {
  it("[EXP-050] the list's touchmove is cancelled only while a drag runs, so a swipe still scrolls", () => {
    const onHandle = vi.fn();
    const { container, getByTestId } = render(<Harness onCommit={vi.fn()} onHandle={onHandle} />);
    const row = container.querySelector("[data-testid=row]")!;
    expect(touchMove(row)).toBe(false);
    startDrag(container, "a");
    expect(onHandle).toHaveBeenCalledWith(true);
    expect(touchMove(row)).toBe(true);
    act(() => pointer("pointerup"));
    expect(touchMove(getByTestId("list"))).toBe(false);
  });

  it("[EXP-050] a held long press and its drag block the touch context menu; before and after they do not", () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<Harness onCommit={vi.fn()} />);
      const row = container.querySelector("[data-testid=row]")!;
      expect(contextMenu(row)).toBe(false);
      act(() => {
        row.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
      });
      // Android opens its menu while the finger is still held, before or as the item lifts.
      expect(contextMenu(row)).toBe(true);
      act(() => vi.advanceTimersByTime(600));
      expect(contextMenu(row)).toBe(true);
      expect(touchMove(row)).toBe(true);
      act(() => pointer("pointerup"));
      expect(contextMenu(row)).toBe(false);
      // A press released early is not a long press any more.
      act(() => {
        row.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
      });
      act(() => pointer("pointerup"));
      expect(contextMenu(row)).toBe(false);
    } finally {
      // Flush what ran under fake timers (the post-drag click guard, React's scheduler) before switching back.
      act(() => vi.runOnlyPendingTimers());
      vi.useRealTimers();
    }
  });

  it("[EXP-032] a pointerdown on a disabled handle does nothing", () => {
    const onHandle = vi.fn();
    const { container } = render(<Harness onCommit={vi.fn()} disabled onHandle={onHandle} />);
    startDrag(container, "a");
    expect(onHandle).toHaveBeenCalledWith(false);
    act(() => pointer("pointermove", 250));
    expect(order(container)).toEqual(["a", "b", "c"]);
    expect(touchMove(container.querySelector("[data-testid=row]")!)).toBe(false);
  });

  it("[EXP-032] two pointer moves before a re-render start from the latest order", () => {
    const onCommit = vi.fn();
    const { container } = render(<Harness onCommit={onCommit} />);
    startDrag(container, "a");
    act(() => {
      pointer("pointermove", 250); // a goes to c's slot: b, c, a
      pointer("pointermove", 150); // then to b's slot (index 0 of the new order): a, b, c
    });
    expect(order(container)).toEqual(["a", "b", "c"]);
    act(() => pointer("pointerup"));
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("[EXP-032] pointercancel reverts the move without saving", () => {
    const onCommit = vi.fn();
    const { container } = render(<Harness onCommit={onCommit} />);
    startDrag(container, "a");
    act(() => pointer("pointermove", 250));
    expect(order(container)).toEqual(["b", "c", "a"]);
    act(() => pointer("pointercancel"));
    expect(order(container)).toEqual(["a", "b", "c"]);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("[EXP-032] Escape cancels a pointer drag", () => {
    const onCommit = vi.fn();
    const { container } = render(<Harness onCommit={onCommit} />);
    startDrag(container, "a");
    act(() => pointer("pointermove", 250));
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(order(container)).toEqual(["a", "b", "c"]);
    act(() => pointer("pointerup"));
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("[EXP-032] unmounting during a drag removes the window listeners", () => {
    const onCommit = vi.fn();
    const { container, unmount } = render(<Harness onCommit={onCommit} />);
    startDrag(container, "a");
    act(() => pointer("pointermove", 250));
    unmount();
    pointer("pointerup");
    expect(onCommit).not.toHaveBeenCalled();
  });
});
