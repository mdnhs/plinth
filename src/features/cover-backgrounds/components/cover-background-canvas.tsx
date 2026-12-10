// client: renders lazy WebGL React Bits cover backgrounds with IntersectionObserver pause, reduced motion & Figma poster fallback
"use client";

import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { CoverBgConfigRow } from "@/server/db/schema";
import { buildCoverComponentProps } from "../props-adapter";
import { CoverThumbnail } from "./cover-thumbnail";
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

/**
 * Renders the selected React Bits WebGL cover background (`PRO-030`..`PRO-032`) with:
 * - lazy dynamic loading (`ssr: false`)
 * - automatic pause via `IntersectionObserver` when `pauseOffscreen` is enabled
 * - the Figma thumbnail (`public/cover-backgrounds/<slug>.webp`) as the poster: shown under
 *   `prefers-reduced-motion`, while the background loads, and by `CoverErrorBoundary` when
 *   headless/restricted browsers lack WebGL2/WebGPU. It is hidden once the live layer has content.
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

  const showLive = Boolean(Component) && !forceStatic && !reducedMotion;
  const liveRef = useRef<HTMLDivElement>(null);
  const [liveReady, setLiveReady] = useState(false);

  // The poster stays visible until the live background has rendered something.
  useEffect(() => {
    const el = liveRef.current;
    if (!showLive || !el) return;
    const check = () => setLiveReady(el.childElementCount > 0);
    check();
    if (typeof MutationObserver !== "function") return;
    const observer = new MutationObserver(check);
    observer.observe(el, { childList: true });
    return () => observer.disconnect();
  }, [showLive, slug]);

  const poster = <CoverThumbnail slug={slug} />;
  // The Figma poster is painted in the default palette. While the live canvas is still loading, a fill
  // from the site's accent scale shows instead, so the first paint matches the theme.
  const loadingFill = (
    <div
      data-slot="cover-loading-fill"
      className="size-full bg-linear-to-br from-accent-900 to-accent-950"
    />
  );
  const waitingForLive = showLive && !liveReady && config.useBrandColors;

  return (
    <div
      ref={containerRef}
      data-slot="cover-background-canvas"
      data-cover-slug={slug}
      data-cover-animating={animating ? "true" : "false"}
      aria-hidden="true"
      className={["relative overflow-hidden bg-[#09090b]", className].filter(Boolean).join(" ")}
    >
      {!showLive || !liveReady ? (waitingForLive ? loadingFill : poster) : null}
      {showLive && Component ? (
        <div ref={liveRef} className="pointer-events-none absolute inset-0 size-full">
          <CoverErrorBoundary fallback={poster}>
            <Component {...props} />
          </CoverErrorBoundary>
        </div>
      ) : null}
    </div>
  );
}
