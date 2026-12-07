import { act, fireEvent, render } from "@testing-library/react";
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

type Tile = { id: string };
const tiles: Tile[] = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];

/** A two-column grid of 100px tiles (a b / c d); a tile is a focusable button that takes the key presses. */
function GridHarness({ onCommit }: { onCommit: (next: Tile[], previous: Tile[]) => void }) {
  const [list, setList] = useState(tiles);
  const reorder = useReorderList({
    items: list,
    getId: (i) => i.id,
    getLabel: (i) => i.id,
    onPreview: setList,
    onCommit,
    orientation: "grid",
    positionContext: "Frontend",
  });
  const { announcement, bindTouchArea } = reorder;
  return (
    <>
      <p data-testid="live" aria-live="polite">
        {announcement}
      </p>
      <ul ref={bindTouchArea} data-testid="grid">
        {list.map((item) => (
          <li
            key={item.id}
            data-testid="tile"
            ref={(el) => {
              reorder.register(item.id)(el);
              if (el) {
                const at = tiles.findIndex((i) => i.id === item.id);
                const left = (at % 2) * 100;
                const top = Math.floor(at / 2) * 100;
                el.getBoundingClientRect = () =>
                  ({ left, top, width: 100, height: 100 }) as DOMRect;
              }
            }}
          >
            <button
              type="button"
              aria-label={`Tile ${item.id}`}
              onKeyDown={(e) => reorder.onHandleKeyDown(item.id, e)}
              onPointerDown={(e) => {
                e.stopPropagation();
                reorder.onHandlePointerDown(item.id, e);
              }}
            >
              {item.id}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

const live = (container: HTMLElement) => container.querySelector("[data-testid=live]")!.textContent;

const gridOrder = (container: HTMLElement) =>
  [...container.querySelectorAll("[data-testid=tile]")].map((el) => el.textContent).join("");

function press(container: HTMLElement, id: string, init: KeyboardEventInit) {
  const button = container.querySelector(`[aria-label="Tile ${id}"]`)!;
  return fireEvent.keyDown(button, init);
}

function gridDrag(container: HTMLElement, id: string, x: number, y: number) {
  const handle = container.querySelector(`[aria-label="Tile ${id}"]`)!;
  act(() => {
    handle.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
  });
  act(() => {
    const move = new Event("pointermove") as Event & { clientX: number; clientY: number };
    move.clientX = x;
    move.clientY = y;
    window.dispatchEvent(move);
  });
  act(() => {
    window.dispatchEvent(new Event("pointerup"));
  });
}

describe("useReorderList grid mode", () => {
  it("[TEC-035] Alt+ArrowRight and Alt+ArrowDown move a tile one place in reading order and save each move", () => {
    const onCommit = vi.fn();
    const { container } = render(<GridHarness onCommit={onCommit} />);
    press(container, "a", { key: "ArrowRight", altKey: true });
    expect(gridOrder(container)).toBe("bacd");
    expect(onCommit).toHaveBeenCalledTimes(1);
    press(container, "a", { key: "ArrowDown", altKey: true });
    expect(gridOrder(container)).toBe("bcad");
    expect(onCommit).toHaveBeenCalledTimes(2);
  });

  it("[TEC-035] Alt+ArrowLeft and Alt+ArrowUp move a tile one place back", () => {
    const onCommit = vi.fn();
    const { container } = render(<GridHarness onCommit={onCommit} />);
    press(container, "d", { key: "ArrowLeft", altKey: true });
    expect(gridOrder(container)).toBe("abdc");
    press(container, "d", { key: "ArrowUp", altKey: true });
    expect(gridOrder(container)).toBe("adbc");
  });

  it("[TEC-035] plain arrows, Enter and Space keep their button meaning and do not reorder", () => {
    const onCommit = vi.fn();
    const { container } = render(<GridHarness onCommit={onCommit} />);
    for (const key of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Enter", " "]) {
      const notPrevented = press(container, "b", { key });
      expect(notPrevented).toBe(true);
    }
    expect(gridOrder(container)).toBe("abcd");
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("[TEC-035] the first tile cannot move back and the last cannot move forward; the live region says so", () => {
    const onCommit = vi.fn();
    const { container } = render(<GridHarness onCommit={onCommit} />);
    press(container, "a", { key: "ArrowLeft", altKey: true });
    expect(live(container)).toBe("a is already first, position 1 of 4 in Frontend.");
    press(container, "d", { key: "ArrowDown", altKey: true });
    expect(live(container)).toBe("d is already last, position 4 of 4 in Frontend.");
    expect(gridOrder(container)).toBe("abcd");
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("[TEC-035] a keyboard move is announced with the new position", () => {
    const { container } = render(<GridHarness onCommit={vi.fn()} />);
    press(container, "b", { key: "ArrowRight", altKey: true });
    expect(live(container)).toBe("b, position 3 of 4 in Frontend");
  });

  it("[TEC-035] a pointer drop lands on the tile whose centre is nearest in two dimensions", () => {
    const onCommit = vi.fn();
    const { container } = render(<GridHarness onCommit={onCommit} />);
    // (150, 150) is the centre of the bottom-right tile "d": a goes there, in reading order b c d a.
    gridDrag(container, "a", 150, 150);
    expect(gridOrder(container)).toBe("bcda");
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it("[TEC-035] a keyboard move commits the new order and the order before it (for the revert)", () => {
    const onCommit = vi.fn();
    const { container } = render(<GridHarness onCommit={onCommit} />);
    press(container, "b", { key: "ArrowDown", altKey: true });
    const ids = (list: Tile[]) => list.map((t) => t.id).join("");
    expect(onCommit).toHaveBeenCalledTimes(1);
    const [next, previous] = onCommit.mock.calls[0]! as [Tile[], Tile[]];
    expect(ids(next)).toBe("acbd");
    expect(ids(previous)).toBe("abcd");
  });

  it("[TEC-035] a backward pointer drag across rows with an off-centre drop lands on the nearest tile", () => {
    const onCommit = vi.fn();
    const { container } = render(<GridHarness onCommit={onCommit} />);
    // (30, 20) is nearest the centre of "a" (50, 50): "d" goes first; previous is the order before the drag.
    gridDrag(container, "d", 30, 20);
    expect(gridOrder(container)).toBe("dabc");
    const [next, previous] = onCommit.mock.calls[0]! as [Tile[], Tile[]];
    expect(next.map((t) => t.id).join("")).toBe("dabc");
    expect(previous.map((t) => t.id).join("")).toBe("abcd");
  });
});
