// client: renders lazy WebGL React Bits cover backgrounds with IntersectionObserver pause, reduced motion & error fallback
"use client";

import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { CoverBgConfigRow } from "@/server/db/schema";
import type { CoverBgCategory } from "../catalog";
import { COVER_BG_BY_SLUG } from "../catalog";
import { buildCoverComponentProps, paletteForAccent } from "../props-adapter";
import { COVER_LOADERS } from "./dynamic-loaders";

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function subscribeDomAccent(callback: () => void): () => void {
  if (typeof document === "undefined" || typeof MutationObserver !== "function") return () => {};
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-accent"],
  });
  return () => observer.disconnect();
}

function getDomAccentSnapshot(): string | null {
  if (typeof document === "undefined") return null;
  return document.documentElement.getAttribute("data-accent");
}

function StaticCoverPoster({
  slug,
  accent,
  useBrandColors,
  intensity,
}: {
  slug: string;
  accent?: string | null;
  useBrandColors: boolean;
  intensity: number;
}) {
  const meta = COVER_BG_BY_SLUG.get(slug);
  const category: CoverBgCategory = meta?.category ?? "lines-waves";

  const style = useMemo<CSSProperties>(() => {
    const palette = useBrandColors
      ? paletteForAccent(accent)
      : { primary: "#8b5cf6", secondary: "#06b6d4", bright: "#c4b5fd", deep: "#1e1b4b" };
    const opacity = 0.35 + (intensity / 100) * 0.5;

    switch (category) {
      case "light-rays":
        return {
          backgroundColor: "#09090b",
          backgroundImage: `radial-gradient(ellipse 85% 65% at 50% 0%, ${palette.primary}88 0%, ${palette.secondary}44 45%, #09090b 85%)`,
          opacity: 0.75 + opacity * 0.25,
        };
      case "particles":
        return {
          backgroundColor: "#09090b",
          backgroundImage: `radial-gradient(${palette.bright}55 1.25px, transparent 1.25px), radial-gradient(circle at 70% 25%, ${palette.primary}33 0%, transparent 55%)`,
          backgroundSize: "14px 14px, 100% 100%",
        };
      case "grids":
        return {
          backgroundColor: "#09090b",
          backgroundImage: `linear-gradient(to right, ${palette.primary}28 1px, transparent 1px), linear-gradient(to bottom, ${palette.primary}28 1px, transparent 1px), radial-gradient(circle at 50% 45%, ${palette.secondary}44 0%, transparent 70%)`,
          backgroundSize: "20px 20px, 20px 20px, 100% 100%",
        };
      case "liquid":
        return {
          backgroundColor: "#09090b",
          backgroundImage: `radial-gradient(circle at 22% 35%, ${palette.primary}80 0%, transparent 52%), radial-gradient(circle at 75% 60%, ${palette.secondary}70 0%, transparent 55%), radial-gradient(circle at 48% 85%, ${palette.deep} 0%, #09090b 70%)`,
        };
      case "retro":
        return {
          backgroundColor: "#050705",
          backgroundImage: `repeating-linear-gradient(0deg, ${palette.primary}22 0px, ${palette.primary}22 2px, transparent 2px, transparent 5px), radial-gradient(circle at 55% 45%, ${palette.secondary}44 0%, transparent 68%)`,
        };
      case "lines-waves":
      default:
        return {
          backgroundColor: "#09090b",
          backgroundImage: `radial-gradient(ellipse 90% 80% at 52% 48%, ${palette.secondary}77 0%, ${palette.deep}aa 48%, #09090b 82%), repeating-radial-gradient(circle at 52% 48%, ${palette.bright}30 0 2px, transparent 2px 9px)`,
        };
    }
  }, [accent, category, intensity, useBrandColors]);

  return <div data-slot="cover-poster" aria-hidden="true" className="size-full" style={style} />;
}

class CoverErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

export function CoverThumbnailPoster({
  slug,
  config,
  accent,
  className,
}: {
  slug: string;
  config: CoverBgConfigRow;
  accent?: string | null;
  className?: string;
}) {
  return (
    <div
      data-slot="cover-thumbnail-poster"
      className={["relative overflow-hidden bg-[#09090b]", className].filter(Boolean).join(" ")}
    >
      <StaticCoverPoster
        slug={slug}
        accent={accent}
        useBrandColors={config.useBrandColors}
        intensity={config.intensity}
      />
    </div>
  );
}

/**
 * Renders the selected React Bits WebGL cover background (`PRO-030`..`PRO-032`) with:
 * - lazy dynamic loading (`ssr: false`)
 * - automatic pause via `IntersectionObserver` when `pauseOffscreen` is enabled
 * - `prefers-reduced-motion` static poster fallback
 * - `CoverErrorBoundary` fallback when headless/restricted browsers lack WebGL2/WebGPU.
 */
export function CoverBackgroundCanvas({
  slug,
  config,
  accent,
  className,
  forceStatic = false,
  onMotionChange,
}: {
  slug: string;
  config: CoverBgConfigRow;
  accent?: string | null;
  className?: string;
  /** Forces static poster fallback (useful in unit tests / thumbnails). */
  forceStatic?: boolean;
  onMotionChange?: (animating: boolean) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);

  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  );
  const domAccent = useSyncExternalStore(subscribeDomAccent, getDomAccentSnapshot, () => null);
  const resolvedAccent = accent !== undefined ? accent : domAccent;

  useEffect(() => {
    if (!config.pauseOffscreen || typeof IntersectionObserver !== "function") return;
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [config.pauseOffscreen]);

  const effectiveInView = config.pauseOffscreen ? inView : true;
  const animating = !forceStatic && !reducedMotion && effectiveInView;

  useEffect(() => {
    onMotionChange?.(animating);
  }, [animating, onMotionChange]);

  const Component = COVER_LOADERS[slug];
  const props = useMemo(
    () => buildCoverComponentProps(slug, config, resolvedAccent, !animating),
    [slug, config, resolvedAccent, animating],
  );

  const poster = (
    <StaticCoverPoster
      slug={slug}
      accent={resolvedAccent}
      useBrandColors={config.useBrandColors}
      intensity={config.intensity}
    />
  );

  return (
    <div
      ref={containerRef}
      data-slot="cover-background-canvas"
      data-cover-slug={slug}
      data-cover-animating={animating ? "true" : "false"}
      aria-hidden="true"
      className={["relative overflow-hidden bg-[#09090b]", className].filter(Boolean).join(" ")}
    >
      {poster}
      {Component && !forceStatic && !reducedMotion ? (
        <div className="pointer-events-none absolute inset-0 size-full">
          <CoverErrorBoundary fallback={poster}>
            <Component {...props} />
          </CoverErrorBoundary>
        </div>
      ) : null}
    </div>
  );
}
