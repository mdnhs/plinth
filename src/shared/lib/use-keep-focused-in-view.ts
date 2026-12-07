import { useEffect, type RefObject } from "react";

/** Space kept between the focused field (or the caret) and the edge of the visible band. */
const MARGIN = 16;

/** The nearest ancestor that scrolls vertically, or null for the page itself. */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return null;
}

/** What has to be visible: the caret in a rich-text editor (a tall box), else the field's box. */
function targetRect(el: HTMLElement): DOMRect {
  if (el.isContentEditable) {
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (rect.height > 0 || rect.top !== 0) return rect;
      const node = range.startContainer;
      const host = node instanceof HTMLElement ? node : node.parentElement;
      if (host) return host.getBoundingClientRect();
    }
  }
  return el.getBoundingClientRect();
}

/**
 * Keeps the focused field of `container` visible above the on-screen keyboard (BLG-053; the EDU-051 rule for a
 * page). The visible band is the visual viewport (`offsetTop` .. `offsetTop + height`, layout coordinates), cut at
 * the top of `obstacle()` (a docked bar) when that sits higher. On focus, and on the viewport's `resize` and `scroll`
 * (an opening keyboard shrinks or pans it after the focus), the nearest scroll container is moved by the smallest
 * amount that brings the field, or the caret in a rich-text editor, inside the band. While the keyboard overlays the
 * page, `--keyboard-inset` on the container (its height) lets the container pad its end, so its last line can still
 * be scrolled above the keyboard. A pinch zoom is left alone.
 */
export function useKeepFocusedInView(
  enabled: boolean,
  container: RefObject<HTMLElement | null>,
  obstacle?: () => HTMLElement | null,
) {
  useEffect(() => {
    if (!enabled) return;
    const viewport = window.visualViewport;
    const reveal = () => {
      const root = container.current;
      // An overlaying keyboard leaves the page its full height: the container gets room to scroll its end above it.
      if (root && viewport && Math.abs((viewport.scale ?? 1) - 1) <= 0.01) {
        const inset = Math.max(
          0,
          Math.round(window.innerHeight - (viewport.height + viewport.offsetTop)),
        );
        root.style.setProperty("--keyboard-inset", `${inset}px`);
      }
      const active = document.activeElement as HTMLElement | null;
      if (!root || !active || !root.contains(active)) return;
      if (!active.matches("input, textarea, select, [contenteditable='true']")) return;
      if (viewport && Math.abs((viewport.scale ?? 1) - 1) > 0.01) return;
      const top = (viewport?.offsetTop ?? 0) + MARGIN;
      let bottom = (viewport ? viewport.offsetTop + viewport.height : window.innerHeight) - MARGIN;
      const bar = obstacle?.();
      if (bar && !bar.contains(active))
        bottom = Math.min(bottom, bar.getBoundingClientRect().top - MARGIN);
      const rect = targetRect(active);
      let delta = 0;
      if (rect.bottom > bottom) delta = rect.bottom - bottom;
      if (rect.top - delta < top) delta = rect.top - top;
      if (Math.abs(delta) < 1) return;
      const scroller = scrollParent(active);
      if (scroller) scroller.scrollTop += delta;
      else window.scrollBy(0, delta);
    };
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        reveal();
      });
    };
    viewport?.addEventListener("resize", schedule);
    viewport?.addEventListener("scroll", schedule);
    document.addEventListener("focusin", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
      document.removeEventListener("focusin", schedule);
    };
  }, [enabled, container, obstacle]);
}
