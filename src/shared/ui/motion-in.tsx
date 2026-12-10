// client: small motion building blocks that play when they scroll into view
"use client";

import { motion, useInView, useMotionValue, useScroll, useSpring, useTransform } from "motion/react";
import { useRef, type ReactNode } from "react";

const EASE = [0.16, 1, 0.3, 1] as const;
const VIEWPORT = { once: true, amount: 0.2 } as const;

/** A vertical line that draws itself from the top down (the experience timeline rail). */
export function DrawLine({ className, "data-slot": slot }: { className?: string; "data-slot"?: string }) {
  return (
    <motion.span
      data-slot={slot}
      className={className}
      initial={{ scaleY: 0 }}
      whileInView={{ scaleY: 1 }}
      viewport={VIEWPORT}
      transition={{ duration: 1.1, ease: EASE, delay: 0.25 }}
      style={{ transformOrigin: "top" }}
    />
  );
}

/** Pops its child in from a small scale (a timeline dot or logo). */
export function PopIn({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ scale: 0.4, opacity: 0 }}
      whileInView={{ scale: 1, opacity: 1 }}
      viewport={VIEWPORT}
      transition={{ type: "spring", stiffness: 220, damping: 18, delay }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Wraps `children` in a div that gets `data-in-view` the first time it is on screen, so CSS can run a one-off
 * entrance (the GitHub heatmap wave) exactly when the person can see it.
 */
export function InViewBox({
  children,
  className,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  role?: string;
  "aria-label"?: string;
  "data-slot"?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });
  return (
    <div ref={ref} className={className} data-in-view={inView ? "" : undefined} {...rest}>
      {children}
    </div>
  );
}

/** Rises and fades in as a block when it scrolls into view (the footer wordmark lines). */
export function Rise({
  children,
  className,
  delay = 0,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  "data-slot"?: string;
}) {
  return (
    <motion.span
      className={className}
      initial={{ opacity: 0, y: 60 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 1, ease: EASE, delay }}
      {...rest}
    >
      {children}
    </motion.span>
  );
}

/** A thin brand line under the top edge that fills with the page scroll. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.4 });
  return (
    <motion.div
      aria-hidden="true"
      data-slot="scroll-progress"
      style={{ scaleX, transformOrigin: "0% 50%" }}
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 bg-brand"
    />
  );
}

/** Moves its child slower than the page while the hero is on screen (a gentle parallax). */
export function Parallax({ children, className, distance = 60 }: { children: ReactNode; className?: string; distance?: number }) {
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 500], [0, distance]);
  return (
    <motion.div style={{ y }} className={className}>
      {children}
    </motion.div>
  );
}

/** The child leans a few pixels toward the pointer and springs back (CTA buttons). Off for touch. */
export function Magnetic({ children, strength = 0.25 }: { children: ReactNode; strength?: number }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 200, damping: 18, mass: 0.5 });
  const sy = useSpring(y, { stiffness: 200, damping: 18, mass: 0.5 });
  return (
    <motion.div
      style={{ x: sx, y: sy, display: "inline-block" }}
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse") return;
        const box = event.currentTarget.getBoundingClientRect();
        x.set((event.clientX - (box.left + box.width / 2)) * strength);
        y.set((event.clientY - (box.top + box.height / 2)) * strength);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}
