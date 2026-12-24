"use client";

import { type ReactNode, useEffect, useRef } from "react";

import Lenis from "lenis";

import { usePerformanceTier } from "@/hooks/use-performance-tier";
import { setLenisInstance } from "@/lib/scroll/lenis-instance";
import {
  type ScrollDirection,
  publishScrollMotion,
} from "@/lib/scroll/scroll-motion-engine";
import { useTheatreIntro } from "@/providers/theatre-intro-provider";

interface SmoothScrollProviderProps {
  children: ReactNode;
}

/**
 * Main scroll path is 100% native browser scrolling inside
 * #scroll-container with natural scrolling (no CSS snap, no library).
 *
 * Lenis was removed from this path: its RAF-driven scrollTop interpolation
 * fought native snap (snap yanked mid-flight → Lenis re-interpolated →
 * visible teleport), and nav targets computed for anchor-centering never
 * matched snap-start rest positions.
 *
 * Desktop root wheel intent is claimed before native scrolling can advance
 * the page and is handed to the gesture controller's single-target tween.
 * Touch, keyboard, and intentionally free-scrolling regions remain native;
 * the post-gesture settle (see section-settle.ts) only corrects those paths
 * when they come to rest near a canonical section boundary.
 * The scrollable limit (scrollHeight - clientHeight) is cached and refreshed
 * on structural signals only — the hot scroll path reads scrollTop and
 * reuses the cached limit, never measuring layout.
 * Context stays (always null) so existing consumers don't break.
 */
export function SmoothScrollProvider({ children }: SmoothScrollProviderProps) {
  const { hasEntered } = useTheatreIntro();
  const tier = usePerformanceTier();
  const rafIdRef = useRef<number | null>(null);
  const lastScrollRef = useRef(0);
  const lastTimeRef = useRef(0);
  const lastDirectionRef = useRef<ScrollDirection>(0);
  useEffect(() => {
    if (!hasEntered) return;

    const isDesktopFinePointer = window.matchMedia(
      "(pointer: fine) and (min-width: 1024px)",
    ).matches;
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const useLenis =
      isDesktopFinePointer && tier !== "low" && !prefersReducedMotion;

    if (useLenis) {
      const lenis = new Lenis({
        lerp: 0.1,
        smoothWheel: true,
        syncTouch: false,
      });
      setLenisInstance(lenis);

      lenis.on("scroll", (e) => {
        const limit = Math.max(0, e.limit);
        const scroll = e.scroll;
        const direction: ScrollDirection =
          e.direction === 1 ? 1 : e.direction === -1 ? -1 : 0;
        publishScrollMotion({
          scroll,
          velocity: e.velocity,
          direction,
          limit,
          progress: limit > 0 ? scroll / limit : 0,
        });
      });

      let lenisRaf = 0;
      const raf = (time: number) => {
        lenis.raf(time);
        lenisRaf = requestAnimationFrame(raf);
      };
      lenisRaf = requestAnimationFrame(raf);

      return () => {
        cancelAnimationFrame(lenisRaf);
        setLenisInstance(null);
        lenis.destroy();
      };
    }

    lastScrollRef.current = window.scrollY;
    lastTimeRef.current = performance.now();

    // P0: cached scrollable limit — refreshed on structural signals only,
    // never measured inside the per-frame publish path.
    let cachedLimit = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight,
    );
    const refreshLimit = () => {
      cachedLimit = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight,
      );
    };

    const publish = () => {
      rafIdRef.current = null;
      const scroll = window.scrollY;
      const now = performance.now();
      const dtMs = Math.max(1, now - lastTimeRef.current);
      const delta = scroll - lastScrollRef.current;
      // Lenis-compatible unit: px per animation frame (~16.7ms).
      const velocity = (delta / dtMs) * 16.667;
      const direction: ScrollDirection =
        delta > 0.01 ? 1 : delta < -0.01 ? -1 : lastDirectionRef.current;
      lastDirectionRef.current = direction;
      // Hot path: reuse cached limit (no scrollHeight/clientHeight read).
      const limit = cachedLimit;
      lastScrollRef.current = scroll;
      lastTimeRef.current = now;
      publishScrollMotion({
        scroll,
        velocity,
        direction,
        limit,
        progress: limit > 0 ? scroll / limit : 0,
      });
    };

    const onScroll = () => {
      if (rafIdRef.current !== null) return;
      rafIdRef.current = requestAnimationFrame(publish);
    };

    // Structural invalidation: resizes, orientation, and content
    // mount/removal move total scroll height. Scroll itself never
    // refreshes the cache.
    const onResize = () => {
      refreshLimit();
    };
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(refreshLimit);
      ro.observe(document.documentElement);
    }
    const main = document.getElementById("main-content");
    let mo: MutationObserver | null = null;
    if (main && typeof MutationObserver !== "undefined") {
      mo = new MutationObserver(refreshLimit);
      mo.observe(main, { childList: true, subtree: true });
    }
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);

    window.addEventListener("scroll", onScroll, { passive: true });
    // Publish the resting frame so late subscribers get a valid snapshot.
    refreshLimit();
    onScroll();

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      ro?.disconnect();
      mo?.disconnect();
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [hasEntered, tier]);

  return <>{children}</>;
}
