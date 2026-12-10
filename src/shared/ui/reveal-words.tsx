import { Fragment, type CSSProperties } from "react";

/**
 * Splits a string into words that slide up out of a clipped line, one after another (the hero headline reveal).
 * Server-safe: the text stays real text, only wrapped; `delay` (seconds) offsets the whole run.
 */
export function RevealWords({ children, delay = 0.15 }: { children: string; delay?: number }) {
  const words = children.split(/\s+/).filter(Boolean);
  return (
    <>
      {words.map((word, index) => (
        <Fragment key={`${word}-${index}`}>
          {index > 0 ? " " : null}
          <span className="reveal-word">
            <span style={{ "--reveal-delay": `${delay + index * 0.045}s` } as CSSProperties}>
              {word}
            </span>
          </span>
        </Fragment>
      ))}
    </>
  );
}
