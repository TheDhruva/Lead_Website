import { tickCinematicSections } from "@/lib/motion/cinematic-scroll-coordinator";
import { pointerEngine } from "@/lib/motion/pointer-engine";
import { getScrollContainer } from "@/lib/scroll/scroll-container";
import {
  type ScrollMotionFrame,
  subscribeScrollMotion,
} from "@/lib/scroll/scroll-motion-engine";

const SCROLL_ACTIVE_CLASS = "is-scroll-active";
const SCROLL_IDLE_MS = 160;
/** Below this velocity, visual ticks run every other frame. */
const LOW_VELOCITY_THRESHOLD = 0.08;

let unsubscribe: (() => void) | null = null;
let scrollIdleTimer: ReturnType<typeof setTimeout> | null = null;
let scrollActive = false;
let lastScrollY = -1;
let visualTickCounter = 0;

function setScrollActive(next: boolean): void {
  if (scrollActive === next) return;
  scrollActive = next;
  getScrollContainer()?.classList.toggle(SCROLL_ACTIVE_CLASS, next);
  // P1 mobile paint: mirror the state on <html> so CSS can simplify
  // fixed/blurred layers during active scroll without JS per frame.
  document.documentElement.classList.toggle("is-scrolling", next);
  pointerEngine.setScrollPaused(next);
}

function scheduleScrollInactive(): void {
  if (scrollIdleTimer) clearTimeout(scrollIdleTimer);
  scrollIdleTimer = setTimeout(() => {
    scrollIdleTimer = null;
    setScrollActive(false);
  }, SCROLL_IDLE_MS);
}

function shouldSkipVisualTick(motion: ScrollMotionFrame): boolean {
  if (Math.abs(motion.velocity) >= LOW_VELOCITY_THRESHOLD) {
    return false;
  }
  visualTickCounter += 1;
  return visualTickCounter % 2 !== 0;
}

function onScrollMotion(motion: ScrollMotionFrame): void {
  const isMoving =
    Math.abs(motion.velocity) > 0.025 ||
    (lastScrollY >= 0 && Math.abs(motion.scroll - lastScrollY) > 0.5);

  if (isMoving) {
    setScrollActive(true);
    scheduleScrollInactive();
  }

  lastScrollY = motion.scroll;

  if (shouldSkipVisualTick(motion)) {
    return;
  }

  // The coordinator owns geometry: cached section offsets are consumed
  // per frame (no getBoundingClientRect on the scroll path).
  tickCinematicSections(motion);
}

export function isScrollActive(): boolean {
  return scrollActive;
}

export function ensureScrollBus(): void {
  if (unsubscribe) return;
  unsubscribe = subscribeScrollMotion(onScrollMotion);
}
