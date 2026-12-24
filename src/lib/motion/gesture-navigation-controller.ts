import { isReducedMotionPreferred } from "@/lib/media/media";
import { getSectionChoreography } from "@/lib/motion/section-choreography";
import { getLenisInstance } from "@/lib/scroll/lenis-instance";
import { isScrollPanelLocked } from "@/lib/scroll/scroll-lock";

/**
 * Exponential damping rate (s^-1). Higher = snappier catch-up,
 * lower = longer inertial glide. 11 gives an Apple/Lenis-like
 * silky deceleration across 60Hz, 120Hz ProMotion, and 144Hz.
 */
const DAMPING = 11;
const STOP_EPSILON_PX = 0.35;

let bound = false;
let activeCancel: (() => void) | null = null;

/**
 * Stop any active wheel-inertia loop (called when navbar/CTA navigation
 * takes over scroll ownership).
 */
export function cancelGestureNavigation(): void {
  activeCancel?.();
}

function isNestedScroller(
  target: EventTarget | null,
  container: HTMLElement,
): boolean {
  let el = target instanceof Element ? target : null;
  while (el && el !== container) {
    if (el instanceof HTMLElement && el.scrollHeight > el.clientHeight + 8) {
      const style = window.getComputedStyle(el);
      const oy = style.overflowY;
      if (oy === "auto" || oy === "scroll") {
        return true;
      }
    }
    el = el.parentElement;
  }
  return false;
}

function isFormOrMediaTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest("input,textarea,select,[contenteditable]") !== null;
}

/**
 * Continuous 120Hz exponential-damped wheel scroller.
 *
 * Every wheel tick or trackpad flick immediately advances `targetScroll`
 * with zero lockout, while a `dt`-normalized `1 - exp(-DAMPING * dt)`
 * loop interpolates `container.scrollTop` at native display refresh rate.
 * Touch, keyboard, scrollbar drag, and nested scrollers remain native;
 * `section-settle.ts` gently lands on the nearest section after rest.
 */
export function startGestureNavigation(): () => void {
  if (bound) return () => {};
  bound = true;

  let rafId = 0;
  let targetScroll = 0;
  let currentScroll = 0;
  let lastTime = 0;
  let running = false;

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    running = false;
  };

  activeCancel = stopLoop;

  const tick = (now: number) => {
    rafId = 0;
    if (!running) {
      running = false;
      return;
    }

    if (getSectionChoreography().navigating || isScrollPanelLocked()) {
      running = false;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const maxScroll = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight,
    );
    targetScroll = Math.max(0, Math.min(maxScroll, targetScroll));

    const diff = targetScroll - currentScroll;
    if (Math.abs(diff) <= STOP_EPSILON_PX) {
      currentScroll = targetScroll;
      window.scrollTo(0, targetScroll);
      running = false;
      return;
    }

    const alpha = 1 - Math.exp(-DAMPING * dt);
    currentScroll += diff * alpha;
    window.scrollTo(0, currentScroll);
    rafId = requestAnimationFrame(tick);
  };

  const onWheel = (event: WheelEvent) => {
    if (getLenisInstance()) return;
    if (isReducedMotionPreferred()) return;
    if (event.ctrlKey || event.metaKey) return;
    if (isScrollPanelLocked()) return;
    if (getSectionChoreography().navigating) {
      stopLoop();
      return;
    }

    if (
      isFormOrMediaTarget(event.target) ||
      isNestedScroller(event.target, document.documentElement)
    ) {
      return;
    }

    let dy = event.deltaY;
    const dx = event.deltaX;
    if (event.deltaMode === 1) dy *= 16;
    else if (event.deltaMode === 2) {
      dy *= (window.innerHeight || 800) * 0.85;
    }

    if (!Number.isFinite(dy) || dy === 0) return;
    // Let horizontal trackpad gestures pass through to horizontal rails
    if (Math.abs(dx) > Math.abs(dy) * 1.4) return;

    if (event.cancelable) {
      event.preventDefault();
    }

    const maxScroll = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight,
    );

    if (!running) {
      currentScroll = window.scrollY;
      targetScroll = currentScroll;
      lastTime = performance.now();
      running = true;
    }

    targetScroll = Math.max(0, Math.min(maxScroll, targetScroll + dy));

    if (!rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  };

  // Native touch / scrollbar / keyboard takes over immediately
  const onNativeInterrupt = () => {
    stopLoop();
  };

  window.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("touchstart", onNativeInterrupt, {
    passive: true,
  });
  window.addEventListener("pointerdown", onNativeInterrupt, {
    passive: true,
  });

  return () => {
    stopLoop();
    window.removeEventListener("wheel", onWheel);
    window.removeEventListener("touchstart", onNativeInterrupt);
    window.removeEventListener("pointerdown", onNativeInterrupt);
    if (activeCancel === stopLoop) activeCancel = null;
    bound = false;
  };
}
