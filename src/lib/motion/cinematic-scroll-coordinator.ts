import { ensureScrollBus } from "@/lib/scroll/scroll-bus";
import { getScrollContainer } from "@/lib/scroll/scroll-container";
import {
  type ScrollLayoutSnapshot,
  createScrollLayoutSnapshot,
} from "@/lib/scroll/scroll-layout-snapshot";
import {
  type ScrollMotionFrame,
  type SectionRect,
  computeSectionEnterProgress,
  getScrollMotionFrame,
} from "@/lib/scroll/scroll-motion-engine";

export type CinematicSectionPreset =
  "hero" | "services" | "videos" | "projects" | "contact";

interface CinematicEntry {
  element: HTMLElement;
  /**
   * Content-space geometry (relative to the scrollport at scrollTop=0),
   * measured outside the hot scroll path. Per-frame viewport rects are
   * derived arithmetically from these offsets + the live scroll position,
   * so scrolling never calls getBoundingClientRect().
   */
  contentTop: number;
  height: number;
  /** Last written custom-property string — only meaningful changes write. */
  lastEnter: string | null;
}

/** Skip sections more than ~1 viewport away from the visible area. */
const OFFSCREEN_MARGIN_VH = 0.2;

/**
 * Visual quantization for the scroll-linked enter var. Steps are sized
 * below the just-noticeable difference of every consumer in globals.css
 * (opacity deltas ≤ 0.0045, transform deltas ≤ 0.26px) so output is
 * visually identical, while gentle wheel scrolling crosses a step only
 * every ~18px instead of writing (and invalidating a whole section
 * subtree) every frame.
 *
 * Only `--section-enter` is published: it is the sole var any CSS rule
 * consumes (section-level heading/media/detail drift). The former
 * `--section-exit` / `--velocity-scale` channels were measured and
 * written per frame but read by nothing — pure style-invalidation cost
 * on every scroll tick, now removed.
 */
const PROGRESS_STEP = 100; // 0.01 → enter toFixed(2)

const entries = new Map<HTMLElement, CinematicEntry>();

let layoutValid = false;
let cachedLimit = -1;
let cachedViewportH = 0;
// P0: coalesced invalidation — bursts of image/font/mount signals collapse
// into one trailing rAF measurement instead of N synchronous re-measures.
let invalidateQueued = false;
let invalidateRaf = 0;
// Hysteresis: sub-pixel limit jitter (rounding, scrollbar) never
// invalidates geometry.
const LIMIT_EPS = 2;

function clearCinematicVars(el: HTMLElement): void {
  el.style.removeProperty("--section-enter");
  // Legacy channels (removed from the publish path): clear defensively
  // in case an older session's inline styles persist on a revived node.
  el.style.removeProperty("--section-progress");
  el.style.removeProperty("--section-exit");
  el.style.removeProperty("--velocity-scale");
}

function quantize(value: number, steps: number, digits: number): string {
  return (Math.round(value * steps) / steps).toFixed(digits);
}

/** Measure all section geometry — only on layout invalidation, never per frame. */
function measureAll(): boolean {
  if (entries.size === 0) return false;
  const container = getScrollContainer();

  const snapshot: ScrollLayoutSnapshot = createScrollLayoutSnapshot(
    Array.from(entries.keys()),
  );
  const containerTop = container ? container.getBoundingClientRect().top : 0;
  const scrollTop = container ? container.scrollTop : window.scrollY;

  entries.forEach((entry, element) => {
    const rect = snapshot.rects.get(element);
    if (!rect) return;
    entry.contentTop = rect.top - containerTop + scrollTop;
    entry.height = rect.height;
  });

  cachedViewportH = snapshot.viewportH;
  layoutValid = true;
  return true;
}

/**
 * Geometry validity is driven by the scrollable-limit signal: section
 * mounts, content growth, and resizes all move total scroll height, so a
 * limit change is the cue to re-measure. Scroll itself only consumes the
 * cache.
 */
function ensureLayout(limit: number): boolean {
  if (layoutValid && Math.abs(limit - cachedLimit) <= LIMIT_EPS) return true;
  cachedLimit = limit;
  return measureAll();
}

function invalidateLayout(): void {
  layoutValid = false;
}

/**
 * Coalesced invalidation for bursty signals (image load, font swap,
 * lazy-mount storms): multiple calls within one frame schedule a single
 * trailing validation flag — the next tick measures once, batched.
 */
export function requestCinematicRemeasure(): void {
  invalidateLayout();
  if (invalidateQueued) return;
  invalidateQueued = true;
  invalidateRaf = requestAnimationFrame(() => {
    invalidateQueued = false;
    invalidateRaf = 0;
    // Measurement itself stays lazy: the next scroll tick re-measures
    // once via ensureLayout. If nothing scrolls, refresh eagerly so
    // navigation cache never goes stale while idle.
    if (entries.size > 0) {
      const container = getScrollContainer();
      if (container) {
        const limit = Math.max(
          0,
          container.scrollHeight - container.clientHeight,
        );
        ensureLayout(limit);
      }
    }
  });
}

export function cancelCinematicRemeasure(): void {
  if (invalidateQueued) {
    cancelAnimationFrame(invalidateRaf);
    invalidateQueued = false;
    invalidateRaf = 0;
  }
}

/**
 * P1 navigation fast path: cached content-space top for an element,
 * or null when the cache is cold/invalid (caller falls back to GBR).
 */
export function getCachedSectionTop(element: HTMLElement): number | null {
  if (!layoutValid) return null;
  const entry = entries.get(element);
  if (!entry) return null;
  return entry.contentTop;
}

export function tickCinematicSections(motion: ScrollMotionFrame): void {
  if (entries.size === 0) return;
  if (!ensureLayout(motion.limit)) return;

  const viewportH = cachedViewportH;
  const margin = viewportH * OFFSCREEN_MARGIN_VH;

  entries.forEach((entry) => {
    const top = entry.contentTop - motion.scroll;
    const bottom = top + entry.height;

    // Near-viewport gate — pure arithmetic against cached geometry.
    if (bottom < -margin || top > viewportH + margin) return;

    const rect: SectionRect = { top, bottom, height: entry.height };

    const enter = quantize(
      computeSectionEnterProgress(rect, viewportH),
      PROGRESS_STEP,
      2,
    );

    // Write only values that actually changed: identical strings never
    // touch the section subtree (no style invalidation, no recalc).
    if (enter !== entry.lastEnter) {
      entry.element.style.setProperty("--section-enter", enter);
      entry.lastEnter = enter;
    }
  });
}

export function registerCinematicSection(
  element: HTMLElement,
  preset: CinematicSectionPreset,
): void {
  entries.set(element, {
    element,
    contentTop: 0,
    height: 0,
    lastEnter: null,
  });
  element.dataset.cinematic = preset;
  // Bursty mounts coalesce via the trailing invalidator.
  requestCinematicRemeasure();
  ensureScrollBus();
  tickCinematicSections(getScrollMotionFrame());
  armFontRemeasure();
}

// Font swaps shift section geometry without changing scroll height much;
// re-validate once when webfonts settle instead of per-frame.
let fontArmed = false;
function armFontRemeasure(): void {
  if (fontArmed || typeof document === "undefined") return;
  fontArmed = true;
  try {
    const fonts = (
      document as Document & { fonts?: { ready?: Promise<unknown> } }
    ).fonts;
    void fonts?.ready?.then(() => {
      requestCinematicRemeasure();
    });
  } catch {
    // Non-fatal: geometry still refreshes on scroll-limit changes.
  }
}

export function unregisterCinematicSection(element: HTMLElement): void {
  if (entries.delete(element)) {
    invalidateLayout();
  }
  delete element.dataset.cinematic;
  clearCinematicVars(element);
}
