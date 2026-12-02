import { SECTION_IDS, SECTION_ORDER } from "@/constants";
import { MEDIA_DESKTOP } from "@/constants/breakpoints";
import { getSectionChoreography } from "@/lib/motion/section-choreography";
import {
  getSectionNeighbor,
  navigateToSectionId,
} from "@/lib/motion/section-registry";
import {
  getOffsetInScrollContainer,
  getScrollContainer,
  setWheelCancelShield,
} from "@/lib/scroll/scroll-container";
import { isScrollPanelLocked } from "@/lib/scroll/scroll-lock";

/**
 * Hybrid gesture navigation — a lightweight INTENT layer on top of the
 * existing native scroll system.
 *
 * One deliberate desktop wheel gesture navigates at most one major section.
 * The controller claims root-container wheel input before native scrolling
 * can advance the page, but yields to nested scrollers and non-navigation
 * targets. It never writes scroll position itself and never touches React
 * state: once intent is established it hands a single canonical destination
 * to the existing navigation machinery
 * (`navigateToSectionId` → `scrollToSectionElement`, the exact function
 * navbar navigation uses) and the existing tween owns the travel.
 *
 * Transaction model: IDLE → GESTURE_DETECTED → TARGET_LOCKED →
 * PROGRAMMATIC_SCROLL → SETTLED → WAIT_FOR_NEW_GESTURE → IDLE.
 * A locked target is immutable during flight — it never reinterprets the
 * same gesture's residual momentum as a second gesture. A new navigation
 * requires a fresh gesture after the previous one has settled and the
 * input stream has ended.
 *
 * Cost model: per input event only timestamp + arithmetic writes run.
 * DOM queries and layout reads happen at most ONCE per deliberate
 * gesture (at decision time), never per event or per frame.
 */

/** Accumulated direction-consistent wheel travel that counts as intent. */
const WHEEL_TRIGGER_PX = 24;
/** Fast short swipe that counts as intent even below the travel floor. */
const TOUCH_FLICK_MIN_PX = 50;
const TOUCH_FLICK_MAX_MS = 500;
/** px per ms over the trailing touch window. */
const TOUCH_FLICK_MIN_VELOCITY = 0.4;
/** Long deliberate drag that counts as intent at any speed. */
const TOUCH_TRAVEL_MIN_PX = 120;
/** Input/motion gap that ends one gesture and arms the next. */
const IDLE_GAP_MS = 120;
/** Release-timer cadence while locked. */
const RELEASE_CHECK_MS = 80;
/** Failsafe: a lock never outlives this, whatever happens. */
const MAX_LOCK_MS = 1400;
/** Projects entry/exit bands (fraction of a viewport from each end). */
const PROJECTS_EDGE_RATIO = 0.6;
/** Tracks shorter than this behave as normal sections (e.g. reduced motion). */
const PROJECTS_TALL_RATIO = 1.5;
/**
 * Sustained opposite-direction wheel travel that takes over a gesture
 * flight (the user is fighting the tween — a new deliberate intent).
 * Same-direction residual never accumulates here: it is shielded, not
 * counted. Well above any momentum wobble, well below a second section.
 */
const REVERSAL_TAKEOVER_PX = 70;

type Phase =
  | "idle"
  | "gesture_detected"
  | "target_locked"
  | "programmatic_scroll"
  | "settled"
  | "wait_for_new_gesture";

interface TouchSample {
  y: number;
  t: number;
}

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

let bound = false;

/** Live handle of the bound controller, if any (navbar takeover path). */
let activeApi: { cancel: () => void } | null = null;

/**
 * Abort any tracked gesture and drop flight ownership. Called by
 * explicit navigation (navbar/CTA) before it issues the canonical
 * command — the new tween supersedes through the existing newest-wins
 * machinery, so this never cancels scroll movement itself.
 */
export function cancelGestureNavigation(): void {
  activeApi?.cancel();
}

export function startGestureNavigation(): () => void {
  if (bound) return () => {};
  bound = true;

  let phase: Phase = "idle";
  /** True once a gesture was judged non-navigating — stays quiet until a new gesture. */
  let suppressed = false;
  let wheelAccum = 0;
  let wheelSign: 1 | -1 = 1;
  let gestureTarget: EventTarget | null = null;
  let prevWheelAt = 0;
  let lastInputAt = 0;
  let lockStartedAt = 0;
  let releaseTimer: number | null = null;

  // Active touch sequence (touch owns its gesture boundary via touchend).
  let touchStartY = 0;
  let touchStartT = 0;
  let touchTarget: EventTarget | null = null;
  let touchSuppressed = false;
  let touchActive = false;
  let touchMoves: TouchSample[] = [];

  // Owned flight: the tween cancel of the navigation THIS gesture
  // started, its travel direction, and opposite-direction pressure
  // against it. Same-direction residual is shielded at the deadband,
  // never accumulated anywhere.
  let flightCancel: (() => void) | null = null;
  let flightSign: 1 | -1 = 1;
  let reversalAccum = 0;

  const isDesktopViewport = () =>
    typeof window !== "undefined" && window.matchMedia(MEDIA_DESKTOP).matches;

  const clearReleaseTimer = () => {
    if (releaseTimer !== null) {
      window.clearTimeout(releaseTimer);
      releaseTimer = null;
    }
  };

  /** Drop flight ownership: unshield the deadband, forget the cancel. */
  const disengageFlight = () => {
    setWheelCancelShield(null);
    flightCancel = null;
    reversalAccum = 0;
  };

  const toIdle = () => {
    clearReleaseTimer();
    disengageFlight();
    phase = "idle";
    suppressed = false;
    wheelAccum = 0;
    gestureTarget = null;
  };

  /** True while OUR flight owns the tween — the deadband shield predicate.
   * Active when phase is not idle/gesture_detected (i.e. target_locked,
   * programmatic_scroll, settled, or wait_for_new_gesture). */
  const shieldWheel = () =>
    flightCancel !== null && phase !== "idle" && phase !== "gesture_detected";

  const armReleaseCheck = () => {
    clearReleaseTimer();
    releaseTimer = window.setTimeout(() => {
      releaseTimer = null;
      const now = nowMs();
      // Failsafe first: never trap the user in a stale lock.
      if (now - lockStartedAt > MAX_LOCK_MS) {
        toIdle();
        return;
      }
      // Programmatic travel (ours or the navbar's) still owns scroll.
      if (getSectionChoreography().navigating) {
        armReleaseCheck();
        return;
      }
      // The flight is over (arrival, takeover, or supersede) — drop the
      // cancel handle so the shield predicate below releases with it.
      // Release as soon as active wheel input pauses so the next gesture
      // never feels blocked.
      flightCancel = null;
      if (now - lastInputAt < IDLE_GAP_MS) {
        armReleaseCheck();
        return;
      }
      toIdle();
    }, RELEASE_CHECK_MS);
  };

  const enterLocked = () => {
    phase = "target_locked";
    suppressed = false;
    lockStartedAt = nowMs();
    armReleaseCheck();
  };

  /** Decision-time only: never called per event. */
  function isFormFocused(): boolean {
    const ae = document.activeElement as HTMLElement | null;
    if (!ae) return false;
    const tag = ae.tagName;
    return (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      ae.isContentEditable
    );
  }

  /** Decision-time only: one closest() per deliberate gesture. */
  function isSuppressedTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return (
      target.closest("input,textarea,select,[contenteditable],video,audio") !==
      null
    );
  }

  /**
   * Decision-time only: a vertically scrollable nested region (e.g. the
   * desktop video rail) owns wheel input over itself — the gesture must
   * not steal browsing inside it. Walks ancestors up to (not including)
   * the scroll container.
   */
  function isNestedScroller(
    target: EventTarget | null,
    container: HTMLElement,
  ): boolean {
    let el = target instanceof Element ? target : null;
    while (el && el !== container) {
      if (el instanceof HTMLElement && el.scrollHeight > el.clientHeight + 8) {
        return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  /**
   * Decision-time only (and only when the current section IS Projects):
   * the deck interior belongs to the existing cinematic scroll
   * interaction. Entry band scrolls down freely into the deck, exit band
   * scrolls up freely back through it; only the band edges hand off to
   * the neighboring section.
   */
  function projectsZone(): "entry" | "interior" | "exit" | "short" {
    const container = getScrollContainer();
    const el = document.getElementById(SECTION_IDS.projects);
    if (!container || !el) return "short";
    const viewportH = container.clientHeight || window.innerHeight || 800;
    const trackH = el.offsetHeight;
    if (trackH <= viewportH * PROJECTS_TALL_RATIO) return "short";
    const top = getOffsetInScrollContainer(el);
    const scroll = container.scrollTop;
    if (scroll < top + viewportH * PROJECTS_EDGE_RATIO) return "entry";
    const endTop = top + trackH - viewportH;
    if (scroll > endTop - viewportH * PROJECTS_EDGE_RATIO) return "exit";
    return "interior";
  }

  function geometryCurrentSectionId(): string {
    const container = getScrollContainer();
    if (!container) return getSectionChoreography().activeId;

    const scrollTop = container.scrollTop;
    let closestId = getSectionChoreography().activeId;
    let closestDistance = Number.POSITIVE_INFINITY;
    for (const id of SECTION_ORDER) {
      const element = document.getElementById(id);
      if (!element) continue;
      const distance = Math.abs(
        getOffsetInScrollContainer(element) - scrollTop,
      );
      if (distance < closestDistance) {
        closestDistance = distance;
        closestId = id;
      }
    }
    return closestId;
  }

  /**
   * Single decision point for every navigation. Returns after either
   * locking one canonical target or suppressing this gesture — never
   * more than one navigation per call, never called per event.
   */
  function decideAndNavigate(direction: 1 | -1, target: EventTarget | null) {
    if (typeof document !== "undefined" && document.hidden) return;
    // Programmatic travel owns scroll — never second-guess it, and a
    // navbar click implicitly cancels any gesture being tracked.
    if (getSectionChoreography().navigating) {
      suppressed = true;
      return;
    }
    if (
      isScrollPanelLocked() ||
      isFormFocused() ||
      isSuppressedTarget(target)
    ) {
      suppressed = true;
      return;
    }
    const currentId = geometryCurrentSectionId();
    const neighbor = getSectionNeighbor(currentId, direction);
    if (!neighbor) {
      // Past the ends — leave native overscroll alone.
      suppressed = true;
      return;
    }
    const container = getScrollContainer();
    if (container && isNestedScroller(target, container)) {
      suppressed = true;
      return;
    }
    if (currentId === SECTION_IDS.projects) {
      const zone = projectsZone();
      if (zone === "interior") {
        suppressed = true;
        return;
      }
      if (zone === "entry" && direction > 0) {
        // Downward travel into the deck stays free cinematic scrolling.
        suppressed = true;
        return;
      }
      if (zone === "exit" && direction < 0) {
        // Upward travel back through the deck stays free.
        suppressed = true;
        return;
      }
    }
    // Canonical destination: THE section-navigation command navbar
    // navigation also issues, so gesture and navbar land on exactly the
    // same position through exactly one implementation.
    const flight = navigateToSectionId(neighbor);
    if (!flight) {
      suppressed = true;
      return;
    }
    // Ownership transfer: from this point the tween owns movement.
    // Same-gesture residual wheel is shielded from the cancel deadband
    // (it can no longer tear the flight down); touch/keys still cancel
    // instantly as explicit takeover.
    flightCancel = flight;
    flightSign = direction;
    reversalAccum = 0;
    setWheelCancelShield(shieldWheel);
    enterLocked();
  }

  const resetWheelTracking = () => {
    if (phase === "gesture_detected") {
      phase = "idle";
      wheelAccum = 0;
      gestureTarget = null;
    }
  };

  const onWheel = (event: WheelEvent) => {
    // Keep scrolling 100% native below the desktop breakpoint (including
    // wheel/trackpad scrolling in mobile/responsive view).
    if (!isDesktopViewport()) {
      if (phase !== "idle") toIdle();
      else suppressed = false;
      return;
    }
    const now = nowMs();
    const gap = now - prevWheelAt;
    prevWheelAt = now;
    lastInputAt = now;
    const container = getScrollContainer();
    const canOwnWheel =
      container !== null &&
      !event.ctrlKey &&
      !event.metaKey &&
      !isSuppressedTarget(event.target) &&
      !isFormFocused() &&
      !isNestedScroller(event.target, container);
    if (
      phase === "target_locked" ||
      phase === "programmatic_scroll" ||
      phase === "settled"
    ) {
      // If the tween already arrived and a fresh gesture arrives after a brief
      // pause, unlock immediately so the new scroll is never swallowed.
      if (!getSectionChoreography().navigating && gap > IDLE_GAP_MS) {
        toIdle();
      } else {
        if (canOwnWheel && event.cancelable) {
          event.preventDefault();
        }
        // Locked flight: same-direction residual stays shielded and is
        // never interpreted. Only sustained OPPOSITE pushing means the
        // user is fighting the tween — that explicit intent takes over.
        if (flightCancel !== null && !event.ctrlKey && !event.metaKey) {
          let dy = event.deltaY;
          if (event.deltaMode === 1) dy *= 16;
          else if (event.deltaMode === 2) dy = dy > 0 ? 800 : -800;
          if (
            Number.isFinite(dy) &&
            dy !== 0 &&
            Math.sign(dy) !== flightSign &&
            Math.abs(event.deltaX) <= Math.abs(dy) * 1.4
          ) {
            reversalAccum += dy;
            if (Math.abs(reversalAccum) >= REVERSAL_TAKEOVER_PX) {
              const stop = flightCancel;
              disengageFlight();
              phase = "idle";
              // Suppressed until a fresh gesture after silence: the user
              // now free-scrolls, and this same push must not retrigger.
              suppressed = true;
              wheelAccum = 0;
              gestureTarget = null;
              stop();
              return;
            }
          }
        }
        return;
      }
    }
    // A fresh gesture after silence re-arms intent detection.
    if (gap > IDLE_GAP_MS) {
      suppressed = false;
      resetWheelTracking();
    }
    if (suppressed) return;
    if (getSectionChoreography().navigating) {
      resetWheelTracking();
      return;
    }
    if (isScrollPanelLocked()) {
      resetWheelTracking();
      return;
    }
    // Pinch-zoom and modifier gestures are never section intent.
    if (event.ctrlKey || event.metaKey) return;
    // Normalize Firefox line/page deltas into px-scale units without any
    // layout read (line ≈ 16px; a page notch is always deliberate).
    let dy = event.deltaY;
    const dx = event.deltaX;
    if (event.deltaMode === 1) dy *= 16;
    else if (event.deltaMode === 2) dy = dy > 0 ? 800 : -800;
    if (!Number.isFinite(dy) || dy === 0) return;
    // Horizontal browsing (rails, carousels) is never section intent.
    if (Math.abs(dx) > Math.abs(dy) * 1.4) return;
    const sign: 1 | -1 = dy > 0 ? 1 : -1;
    const currentId = geometryCurrentSectionId();
    const projectZone =
      currentId === SECTION_IDS.projects ? projectsZone() : null;
    const freeProjectScroll =
      projectZone === "interior" ||
      (projectZone === "entry" && sign > 0) ||
      (projectZone === "exit" && sign < 0);
    if (
      canOwnWheel &&
      !freeProjectScroll &&
      getSectionNeighbor(currentId, sign) !== null &&
      event.cancelable
    ) {
      // Native scrolling must not advance the container while this gesture
      // is being classified. The locked target is the sole owner of motion.
      event.preventDefault();
    }
    if (phase === "idle") {
      phase = "gesture_detected";
      wheelAccum = 0;
      wheelSign = sign;
      gestureTarget = event.target;
    } else if (sign !== wheelSign) {
      // Direction reversal starts a new intent — never sum oscillation
      // into a false trigger.
      wheelAccum = 0;
      wheelSign = sign;
      gestureTarget = event.target;
    }
    wheelAccum += dy;
    if (Math.abs(wheelAccum) >= WHEEL_TRIGGER_PX) {
      const direction = wheelSign;
      const target = gestureTarget;
      // One shot: the same gesture can never trigger again — the lock
      // (on success) or suppression (on abort) owns the remainder.
      phase = "idle";
      wheelAccum = 0;
      gestureTarget = null;
      decideAndNavigate(direction, target);
    }
  };

  const onTouchStart = (event: TouchEvent) => {
    lastInputAt = nowMs();
    // Touch scrolling stays native below the desktop breakpoint. Section
    // intent on small screens makes ordinary swipes feel like teleportation.
    if (!isDesktopViewport()) {
      touchActive = false;
      touchSuppressed = true;
      return;
    }
    if (
      phase === "target_locked" ||
      getSectionChoreography().navigating ||
      isScrollPanelLocked() ||
      event.touches.length !== 1
    ) {
      touchActive = false;
      touchSuppressed = true;
      return;
    }
    const touch = event.touches[0];
    if (!touch) {
      touchActive = false;
      touchSuppressed = true;
      return;
    }
    touchActive = true;
    touchSuppressed = false;
    touchStartY = touch.clientY;
    touchStartT = nowMs();
    touchTarget = event.target;
    touchMoves = [{ y: touch.clientY, t: touchStartT }];
  };

  const onTouchMove = (event: TouchEvent) => {
    lastInputAt = nowMs();
    if (!touchActive || touchSuppressed) return;
    const touch = event.touches[0];
    if (!touch) return;
    touchMoves.push({ y: touch.clientY, t: nowMs() });
    if (touchMoves.length > 8) touchMoves.shift();
    // Deliberately no mid-drag decision: the finger owns the drag and
    // native scrolling already gives immediate feedback. Intent resolves
    // at lift, where the settle tween takes over without fighting touch.
  };

  const onTouchEnd = (event: TouchEvent) => {
    lastInputAt = nowMs();
    if (!isDesktopViewport()) {
      touchActive = false;
      touchSuppressed = false;
      touchTarget = null;
      touchMoves = [];
      return;
    }
    if (!touchActive) {
      touchSuppressed = false;
      return;
    }
    touchActive = false;
    if (touchSuppressed || phase === "target_locked") {
      touchSuppressed = false;
      return;
    }
    const touch = event.changedTouches[0];
    const endY = touch ? touch.clientY : touchStartY;
    const travel = endY - touchStartY;
    const duration = nowMs() - touchStartT;
    // Trailing-window velocity for flick detection.
    let velocity = 0;
    const cutoff = nowMs() - 150;
    const recent = touchMoves.filter((s) => s.t >= cutoff);
    if (recent.length >= 2) {
      const first = recent[0]!;
      const last = recent[recent.length - 1]!;
      const dt = last.t - first.t;
      if (dt > 0) velocity = (last.y - first.y) / dt;
    }
    const target = touchTarget;
    touchTarget = null;
    touchMoves = [];
    const abs = Math.abs(travel);
    const isFlick =
      abs >= TOUCH_FLICK_MIN_PX &&
      duration <= TOUCH_FLICK_MAX_MS &&
      Math.abs(velocity) >= TOUCH_FLICK_MIN_VELOCITY &&
      Math.sign(velocity) === Math.sign(travel);
    if (abs >= TOUCH_TRAVEL_MIN_PX || isFlick) {
      decideAndNavigate(travel > 0 ? -1 : 1, target);
    }
    // Anything smaller was free scrolling — native position stands.
  };

  const attach = (): boolean => {
    const container = getScrollContainer();
    if (!container) return false;
    container.addEventListener("wheel", onWheel, { passive: false });
    container.addEventListener("touchstart", onTouchStart, { passive: true });
    container.addEventListener("touchmove", onTouchMove, { passive: true });
    container.addEventListener("touchend", onTouchEnd, { passive: true });
    container.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return true;
  };

  // The scroll container mounts in the same commit as this effect's owner;
  // retry once next frame if the lookup races it.
  let attached = attach();
  let retryRaf = 0;
  if (!attached) {
    retryRaf = requestAnimationFrame(() => {
      retryRaf = 0;
      attached = attach();
    });
  }

  // Explicit-navigation takeover handle (navbar/CTA supersede through
  // the tween's newest-wins path; this only drops OUR tracking/shield).
  const api = {
    cancel: () => {
      disengageFlight();
      phase = "idle";
      suppressed = false;
      wheelAccum = 0;
      gestureTarget = null;
      touchActive = false;
      touchSuppressed = false;
      touchTarget = null;
      touchMoves = [];
    },
  };
  activeApi = api;

  return () => {
    if (retryRaf) cancelAnimationFrame(retryRaf);
    const container = getScrollContainer();
    container?.removeEventListener("wheel", onWheel);
    container?.removeEventListener("touchstart", onTouchStart);
    container?.removeEventListener("touchmove", onTouchMove);
    container?.removeEventListener("touchend", onTouchEnd);
    container?.removeEventListener("touchcancel", onTouchEnd);
    clearReleaseTimer();
    disengageFlight();
    if (activeApi === api) activeApi = null;
    bound = false;
  };
}
