import { act, render } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { useReorderList } from "./use-reorder-list";

type Item = { id: string };
const items: Item[] = [{ id: "a" }, { id: "b" }, { id: "c" }];

/** A list of three 100px rows (a at y 0, b at 100, c at 200); the handle starts a pointer drag. */
function Harness({ onCommit }: { onCommit: (next: Item[], previous: Item[]) => void }) {
  const [list, setList] = useState(items);
  const reorder = useReorderList({
    items: list,
    getId: (i) => i.id,
    getLabel: (i) => i.id,
    onPreview: setList,
    onCommit,
  });
  return (
    <ol>
      {list.map((item) => (
        <li
          key={item.id}
          data-testid="row"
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
            onPointerDown={(e) => reorder.onHandlePointerDown(item.id, e)}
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

describe("useReorderList", () => {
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
