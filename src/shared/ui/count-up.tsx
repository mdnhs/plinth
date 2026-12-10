// client: animates the number when it scrolls into view (IntersectionObserver + requestAnimationFrame)
"use client";

import { useEffect, useRef, useState } from "react";

const NUMBER = /\d[\d,]*(?:\.\d+)?/g;

/**
 * Counts every number inside `value` up from 0 once visible ("4,295", "4 yrs", "12+").
 * Text without a number is shown as is. The final text is always the real `value`, so SSR, tests and
 * reduced-motion users see it straight away.
 */
export function CountUp({ value, duration = 1400 }: { value: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    const matches = [...value.matchAll(NUMBER)];
    const node = ref.current;
    if (
      matches.length === 0 ||
      !node ||
      typeof IntersectionObserver === "undefined" ||
      typeof window.matchMedia !== "function" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const format = (raw: string, progress: number) => {
      const decimals = raw.split(".")[1]?.length ?? 0;
      return (Number(raw.replaceAll(",", "")) * progress).toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
        useGrouping: raw.includes(","),
      });
    };
    const render = (progress: number) => {
      let out = "";
      let last = 0;
      for (const m of matches) {
        out += value.slice(last, m.index) + format(m[0], progress);
        last = m.index + m[0].length;
      }
      setShown(out + value.slice(last));
    };

    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        render(1 - Math.pow(1 - t, 4));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      render(0);
      frame = requestAnimationFrame(tick);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value, duration]);

  return (
    <span ref={ref} aria-label={value}>
      {shown}
    </span>
  );
}
