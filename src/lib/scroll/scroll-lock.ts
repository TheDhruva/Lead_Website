import { getSectionChoreography } from "@/lib/motion/section-choreography";
import { getLenisInstance } from "@/lib/scroll/lenis-instance";
import {
  getScrollContainer,
  getScrollTop,
} from "@/lib/scroll/scroll-container";

let lockCount = 0;
let savedScrollTop = 0;

export function isScrollPanelLocked(): boolean {
  return lockCount > 0;
}

export function lockScrollPanel(): void {
  lockCount += 1;
  if (lockCount > 1) return;

  savedScrollTop = getScrollTop();
  const container = getScrollContainer();

  if (container) {
    container.style.overflow = "hidden";
    container.dataset.scrollLocked = "true";
  }

  document.documentElement.style.overflow = "hidden";
  document.body.style.overflow = "hidden";
  getLenisInstance()?.stop();
}

export function unlockScrollPanel(): void {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount > 0) return;

  const container = getScrollContainer();

  if (container) {
    // Restore any drift while locked without animating — scroll position
    // itself is preserved by overflow:hidden, this only guards edge cases.
    // Skipped when a programmatic navigation is intentionally moving scroll:
    // restoring the stale pre-menu position would yank the in-flight tween
    // back and produce a visible jump at navigation start.
    if (!getSectionChoreography().navigating) {
      if (Math.abs(container.scrollTop - savedScrollTop) > 1) {
        container.scrollTop = savedScrollTop;
      }
    }
    container.style.overflow = "";
    delete container.dataset.scrollLocked;
  } else if (!getSectionChoreography().navigating) {
    if (Math.abs(window.scrollY - savedScrollTop) > 1) {
      window.scrollTo(0, savedScrollTop);
    }
  }

  document.documentElement.style.overflow = "";
  document.body.style.overflow = "";
  getLenisInstance()?.start();
}
