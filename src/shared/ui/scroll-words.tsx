// client: reveals words with motion when the title scrolls into view
"use client";

import { motion } from "motion/react";
import { Fragment } from "react";

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Same word-by-word slide-up as the hero title (`RevealWords`), but it plays when the text scrolls into view
 * (once). The viewport observer sits on the clipping box (not on the word inside it, which is clipped away
 * while hidden and would never count as visible). The server render already contains the words.
 */
export function ScrollWords({ children }: { children: string }) {
  const words = children.split(/\s+/).filter(Boolean);
  return (
    <>
      {words.map((word, index) => (
        <Fragment key={`${word}-${index}`}>
          {index > 0 ? " " : null}
          <motion.span
            className="reveal-clip"
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: "some" }}
          >
            <motion.span
              variants={{ hidden: { y: "110%" }, visible: { y: 0 } }}
              transition={{ duration: 0.9, ease: EASE, delay: index * 0.045 }}
              style={{ display: "inline-block" }}
            >
              {word}
            </motion.span>
          </motion.span>
        </Fragment>
      ))}
    </>
  );
}
