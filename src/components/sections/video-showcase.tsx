"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { m, useMotionValue, useTransform } from "framer-motion";
import {
  Maximize,
  Minimize,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";

import { AnimatedText } from "@/components/motion/animated-text";
import { Parallax3D } from "@/components/motion/parallax-3d";
import { Container } from "@/components/ui/container";
import { VIDEO_PLAYBACK_VOLUME } from "@/constants/audio";
import { MEDIA_DESKTOP } from "@/constants/breakpoints";
import { videoItems as defaultVideoItems } from "@/data";
import { useCanPointerReact } from "@/hooks/use-can-pointer-react";
import { useCinematicSection } from "@/hooks/use-cinematic-section";
import { useMediaQuery } from "@/hooks/use-media-query";
import {
  type PerformanceTier,
  usePerformanceTier,
} from "@/hooks/use-performance-tier";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useSectionEnterSound } from "@/hooks/use-section-enter-sound";
import { getOptimizedMediaUrl } from "@/lib/cloudinary";
import { getVideoSources } from "@/lib/media/video-source";
import {
  type PortfolioItemRow,
  fetchPortfolioItems,
  mapRowToVideoItem,
} from "@/lib/portfolio-items";
import { isScrollActive } from "@/lib/scroll/scroll-bus";
import {
  getOffsetInScrollContainer,
  getScrollContainer,
} from "@/lib/scroll/scroll-container";
import { subscribeScrollMotion } from "@/lib/scroll/scroll-motion-engine";
import { cn } from "@/lib/utils";
import { useAudio } from "@/providers/audio-provider";
import type { VideoItem } from "@/types";

/* ─────────────────────────────────────────────────────────────
   Centralized video transition timing — tune here, never inline.
   The switch is a fast editorial CUT (300–500ms total):
   push → cut → settle. No bounce, no elastic easing.
   ───────────────────────────────────────────────────────────── */
const VIDEO_SWITCH_MS = 550;
/** Bounded wait for the swapped source to become playable — never hangs. */
const VIDEO_READY_TIMEOUT_MS = 900;
const EASE_APPLE_SHEET = "cubic-bezier(0.32, 0.72, 0, 1)";

const PRELOAD_THRESHOLD = 0.75;
/** Motion frames above this velocity pause decoding during the gesture. */
const SCROLL_PAUSE_VELOCITY = 0.05;
/** Silence after the last motion frame before playback resumes (150–250ms). */
const SCROLL_SETTLE_RESUME_MS = 200;

const VIDEO_CATEGORIES = [
  "All",
  "Motion Graphic",
  "Insta Reel",
  "Gaming",
  "Documentary",
] as const;

type VideoCategory = (typeof VIDEO_CATEGORIES)[number];

function matchesVideoCategory(
  item: VideoItem,
  category: VideoCategory,
): boolean {
  if (category === "All") return true;
  if (category === "Motion Graphic") {
    return item.category.toLowerCase().includes("motion");
  }
  if (category === "Insta Reel") {
    return (
      item.aspect === "portrait" || item.category.toLowerCase().includes("reel")
    );
  }
  if (category === "Gaming") {
    const c = item.category.toLowerCase();
    return c.includes("gameplay") || c.includes("gaming");
  }
  // Documentary: long-form / brand / talk / youtube landscape pieces
  return (
    item.aspect === "landscape" &&
    !item.category.toLowerCase().includes("gameplay") &&
    !item.category.toLowerCase().includes("motion")
  );
}

function formatNum(n: number) {
  return String(n).padStart(2, "0");
}

/** Forward (01→02) vs backward (04→03), wrap-aware. Drives cut direction. */
function resolveDirection(from: number, to: number, total: number): 1 | -1 {
  if (to === 0 && from === total - 1) return 1;
  if (to === total - 1 && from === 0) return -1;
  return to > from ? 1 : -1;
}

/* ─────────────────────────────────────────────────────────────
   VideoProjectRow — editorial index row, never a card.
   Separators + typography + one lacquer micro-indicator carry
   the active state. Hover only touches transform/opacity.
   ───────────────────────────────────────────────────────────── */
function FilmstripDock({
  items,
  allItems,
  activeId,
  entered,
  reduceMotion,
  tier,
  onSelect,
  onHoverItem,
}: {
  items: VideoItem[];
  allItems: VideoItem[];
  activeId: string;
  entered: boolean;
  reduceMotion: boolean;
  tier: PerformanceTier;
  onSelect: (id: string) => void;
  onHoverItem?: (id: string) => void;
}) {
  const isDesktopDock = useMediaQuery(MEDIA_DESKTOP);
  const dockBlur = !isDesktopDock
    ? undefined
    : tier === "high"
      ? "blur(16px)"
      : tier === "balanced"
        ? "blur(8px)"
        : undefined;
  const trackRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Auto-center the active item inside the playlist dock (vertical on mobile, horizontal on desktop)
  useEffect(() => {
    const track = trackRef.current;
    const activeEl = itemRefs.current[activeId];
    if (!track || !activeEl) return;
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      const targetTop =
        activeEl.offsetTop - track.clientHeight / 2 + activeEl.clientHeight / 2;
      track.scrollTo({
        top: Math.max(0, targetTop),
        behavior: reduceMotion ? "auto" : "smooth",
      });
    } else {
      const targetLeft =
        activeEl.offsetLeft - track.clientWidth / 2 + activeEl.clientWidth / 2;
      track.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: reduceMotion ? "auto" : "smooth",
      });
    }
  }, [activeId, items.length, reduceMotion]);

  return (
    <m.div
      initial={reduceMotion ? false : { opacity: 0, y: 18 }}
      animate={entered ? { opacity: 1, y: 0 } : {}}
      transition={{
        duration: reduceMotion ? 0 : 0.75,
        delay: reduceMotion ? 0 : 0.14,
        ease: [0.32, 0.72, 0, 1],
      }}
      style={
        dockBlur
          ? { WebkitBackdropFilter: dockBlur, backdropFilter: dockBlur }
          : undefined
      }
      className={cn(
        "mx-auto mt-[12px] w-full max-w-[min(92vw,760px)] rounded-[22px] p-[8px]",
        tier === "low" ? "clay-glass--lite" : "clay-glass",
      )}
    >
      <div
        ref={trackRef}
        role="listbox"
        aria-label="Video showcase selector"
        className="relative flex max-h-[260px] flex-col gap-1.5 overflow-y-auto overflow-x-hidden rounded-[14px] pr-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:max-h-[300px] md:max-h-none md:flex-row md:items-center md:gap-2 md:overflow-x-auto md:overflow-y-hidden md:pr-0 md:pb-0.5"
      >
        {items.map((item) => {
          const globalIndex = allItems.findIndex((v) => v.id === item.id);
          const isActive = item.id === activeId;
          return (
            <m.button
              key={item.id}
              ref={(el) => {
                itemRefs.current[item.id] = el;
              }}
              layout={!reduceMotion}
              transition={{ duration: 0.4, ease: [0.32, 0.72, 0, 1] }}
              type="button"
              role="option"
              aria-selected={isActive}
              onClick={() => onSelect(item.id)}
              onMouseEnter={() => onHoverItem?.(item.id)}
              className={cn(
                "group relative flex w-full shrink-0 cursor-pointer items-center gap-2.5 rounded-xl border p-1.5 pr-3 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] md:w-auto",
                isActive
                  ? "border-[#12151A] bg-[#12151A] text-[#F8FAFC] shadow-[0_4px_12px_rgba(15,23,42,0.22)]"
                  : "border-white/80 bg-white/85 text-[#12151A] shadow-[0_2px_8px_rgba(15,23,42,0.08)] hover:bg-white",
              )}
            >
              <span className="relative h-[38px] w-[64px] shrink-0 overflow-hidden rounded-lg bg-[#111111]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getOptimizedMediaUrl(item.poster, "image", 320)}
                  alt=""
                  width={320}
                  height={180}
                  aria-hidden="true"
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </span>
              <span className="flex min-w-0 flex-col">
                <span
                  className={cn(
                    "font-sans text-[10px] font-semibold tracking-[0.12em] tabular-nums",
                    isActive ? "text-[#EAB308]" : "text-[#111111]/55",
                  )}
                >
                  {formatNum(globalIndex + 1)}
                </span>
                <span
                  className={cn(
                    "truncate font-sans text-[11px] font-semibold tracking-[0.06em] uppercase md:max-w-[110px]",
                    isActive ? "text-[#F6F6F4]" : "text-[#111111]",
                  )}
                >
                  {item.title}
                </span>
              </span>
            </m.button>
          );
        })}
      </div>
    </m.div>
  );
}

interface VideoShowcaseProps {
  initialRows?: PortfolioItemRow[];
  serverLoaded?: boolean;
}

export function VideoShowcase({
  initialRows,
  serverLoaded = false,
}: VideoShowcaseProps = {}) {
  const sectionRef = useRef<HTMLElement>(null);
  useCinematicSection(sectionRef, "videos");
  // One soft cinematic breath on meaningful section entry.
  useSectionEnterSound(sectionRef, "hero-transition");
  const canHoverTick = useCanPointerReact();
  const lastHoverRef = useRef<string | null>(null);
  const activeRef = useRef<HTMLVideoElement>(null);
  const nextRef = useRef<HTMLVideoElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const playerWrapRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const cutAnimRef = useRef<Animation | null>(null);
  const switchTimeoutRef = useRef<number | null>(null);
  const generationRef = useRef(0);
  /** Set when the swapped source fires canplay/playing; gates the transition flag. */
  const mediaReadyRef = useRef(false);
  const swapTimeRef = useRef(0);
  const preloadStartedRef = useRef(false);
  /** Id of the item whose sources are currently loaded on activeRef. */
  const sourcesLoadedRef = useRef<string | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const tier = usePerformanceTier();
  const isDesktopLayout = useMediaQuery(MEDIA_DESKTOP);
  const { play, setVideoAudioActive } = useAudio();

  const [items, setItems] = useState<VideoItem[]>(() =>
    initialRows && initialRows.length > 0
      ? initialRows.map(mapRowToVideoItem)
      : defaultVideoItems,
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [activeCategory, setActiveCategory] = useState<VideoCategory>("All");
  const filteredItems = useMemo(
    () => items.filter((item) => matchesVideoCategory(item, activeCategory)),
    [items, activeCategory],
  );

  useEffect(() => {
    if (serverLoaded) return;
    let active = true;
    void fetchPortfolioItems("videos").then((rows) => {
      if (!active || rows.length === 0) return;
      setItems(rows.map(mapRowToVideoItem));
      setCurrentIndex(0);
      sourcesLoadedRef.current = null;
    });
    return () => {
      active = false;
    };
  }, [serverLoaded]);
  const [isSectionVisible, setIsSectionVisible] = useState(false);
  /**
   * Settle-debounced visibility — drives ONLY the play/pause media-pipeline
   * toggle below. Slow/precise manual scrolling can straddle the -6%
   * observation band, flipping the raw signal repeatedly; each flip would
   * otherwise flap v.play()/v.pause() + the global audio broadcast +
   * progress-loop churn mid-gesture. A navbar flight crosses decisively
   * once, which is why nav feels smooth and manual doesn't. Committing
   * after ~150ms of stability absorbs straddles; genuine crossings are
   * delayed imperceptibly (the poster bridge covers the picture).
   * Init/entrance still use the raw signal so nothing mounts late.
   */
  const [isSectionVisibleSettled, setIsSectionVisibleSettled] = useState(false);
  const [enteredOnce, setEnteredOnce] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const isMutedRef = useRef(true);
  const currentIndexRef = useRef(0);
  const isPlayingRef = useRef(false);
  const reducedMotionRef = useRef(false);

  // Outgoing VIDEOS exit (0ms-420ms ahead of tree wipe): push left -55px & soft-dissolve right-to-left
  const exitProgress = useMotionValue(0);
  const exitX = useTransform(exitProgress, [0, 1], [0, -55]);
  const exitOpacity = useTransform(exitProgress, [0, 0.7, 1], [1, 0.92, 0]);
  const exitMask = useTransform(exitProgress, (p) => {
    const edge = 134 - p * 134;
    const solid = edge - 34;
    return `linear-gradient(to right, rgba(0, 0, 0, 1) ${solid.toFixed(1)}%, rgba(0, 0, 0, 0) ${edge.toFixed(1)}%)`;
  });

  useEffect(() => {
    const measure = () => {
      const vidEl = sectionRef.current;
      const projEl = document.getElementById("projects");
      if (!vidEl || !projEl) return null;
      const start = getOffsetInScrollContainer(vidEl);
      const end = Math.max(start + 100, getOffsetInScrollContainer(projEl));
      return { start, span: (end - start) * 0.49 };
    };

    // These anchors depend on layout, not scroll position. Keep geometry
    // reads out of the per-frame scroll subscriber.
    let bounds = measure();
    const refreshBounds = () => {
      bounds = measure();
    };
    const mainEl = document.getElementById("main-content");
    let resizeObserver: ResizeObserver | null = null;
    if (mainEl && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(refreshBounds);
      resizeObserver.observe(mainEl);
    }
    window.addEventListener("resize", refreshBounds);
    window.addEventListener("orientationchange", refreshBounds);

    const unsub = subscribeScrollMotion((next) => {
      if (!bounds) return;
      if (window.innerWidth < 1024) {
        exitProgress.set(0);
        return;
      }
      const raw = (next.scroll - bounds.start) / (bounds.span / 0.49);
      const clamped = raw < 0 ? 0 : raw > 1 ? 1 : raw;
      // Hold still during the 0%->28% dwell zone, then dissolve right-to-left
      const shifted =
        clamped <= 0.28 ? 0 : Math.min(1, (clamped - 0.28) / 0.44);
      const eased = 1 - Math.pow(1 - shifted, 3);
      exitProgress.set(eased);
      if (shifted > 0.02 && activeRef.current && !activeRef.current.paused) {
        activeRef.current.pause();
      }
    });
    return () => {
      unsub();
      resizeObserver?.disconnect();
      window.removeEventListener("resize", refreshBounds);
      window.removeEventListener("orientationchange", refreshBounds);
    };
  }, [exitProgress]);
  /**
   * Scroll-settle hold (SCROLLING_PAUSED) — ref-only, never React state.
   * While the user actively scrolls, decoding + texture upload + progress
   * writes would compete with scroll compositing, so the showcase holds
   * its currentTime and stays paused, resuming ~200ms after motion truly
   * ends. Pause/resume act imperatively on the stable <video> element:
   * scroll frames never render. Distinct from the user's explicit pause
   * and from visibility gating.
   */
  const scrollHoldRef = useRef(false);
  /** The single scroll-settle timer — reset on every motion frame. */
  const resumeTimerRef = useRef<number | null>(null);
  /** Ref mirrors for the imperative subscriber (avoids re-subscribing). */
  const settledVisibleRef = useRef(false);
  const initializedRef = useRef(false);
  const autoplayBlockedRef = useRef(false);
  // Explicit user stop (pause) — autoplay must not override it.
  const userPausedRef = useRef(false);

  const total = items.length;
  const current: VideoItem = items[currentIndex] ?? items[0]!;

  // keep refs in sync
  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    reducedMotionRef.current = prefersReducedMotion;
  }, [prefersReducedMotion]);
  useEffect(() => {
    settledVisibleRef.current = isSectionVisibleSettled;
  }, [isSectionVisibleSettled]);
  useEffect(() => {
    initializedRef.current = initialized;
  }, [initialized]);
  useEffect(() => {
    autoplayBlockedRef.current = autoplayBlocked;
  }, [autoplayBlocked]);

  // lazy init — only when section approaches viewport; entrance fires once
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const root = getScrollContainer();
    const obs = new IntersectionObserver(
      ([entry]) => {
        const visible = !!entry?.isIntersecting;
        setIsSectionVisible(visible);
        if (visible) {
          setInitialized(true);
          setEnteredOnce(true);
        }
      },
      {
        threshold: [0, 0.15, 0.35],
        rootMargin: "-6% 0px -6% 0px",
        root: root ?? null,
      },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Prepare shortly before entry without downloading the full film.
  // Metadata arrives early enough for a clean handoff; video bytes begin
  // when the section becomes visible.
  // Visibility gating is unchanged: play/pause still follows the -6%
  // observer above, and the entrance still fires on actual entry.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const root = getScrollContainer();
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setInitialized(true);
        obs.disconnect();
      },
      {
        threshold: 0,
        rootMargin: "0px 0px 70% 0px",
        root: root ?? null,
      },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Settle the raw visibility signal before it may touch the media
  // pipeline (see state declaration for rationale).
  useEffect(() => {
    const id = window.setTimeout(
      () => setIsSectionVisibleSettled(isSectionVisible),
      150,
    );
    return () => window.clearTimeout(id);
  }, [isSectionVisible]);

  // Poster bridge: warm poster bitmaps only after section initializes.
  // Low-tier devices only warm current + next to avoid decoding all 6 stills.
  useEffect(() => {
    if (typeof window === "undefined" || !initialized) return;
    const targets =
      tier === "low"
        ? [
            items[currentIndexRef.current],
            items[(currentIndexRef.current + 1) % items.length],
          ].filter((x): x is VideoItem => Boolean(x))
        : items;
    for (const item of targets) {
      try {
        const img = new window.Image();
        (img as HTMLImageElement & { decoding?: string }).decoding = "async";
        img.src = item.poster;
      } catch {
        // Non-fatal: the bridge <img> still loads normally.
      }
    }
  }, [initialized, tier, items]);

  // Imperative resume shared by the visibility gate and the
  // scroll-settle timer: plays only when every policy agrees (mounted,
  // settled-visible, not user-stopped, not blocked, not already playing,
  // scroll bus idle, motion allowed). Never seeks — pause/resume
  // preserve currentTime. Mute state is enforced synchronously below.
  const tryResumePlayback = useCallback(() => {
    const v = activeRef.current;
    // Reduced motion: no autoplay ever — poster stays, playback is
    // explicit via the play control only.
    if (reducedMotionRef.current) return;
    if (!v || !initializedRef.current || !settledVisibleRef.current) return;
    if (userPausedRef.current || autoplayBlockedRef.current) return;
    if (isPlayingRef.current || !v.paused) return;
    if (isScrollActive()) return;
    v.muted = isMutedRef.current;
    void v
      .play()
      .then(() => {
        if (!isMutedRef.current) setVideoAudioActive(true);
      })
      .catch(() => setAutoplayBlocked(true));
  }, [setVideoAudioActive]);

  // Visibility gate — the only React-state-driven media toggle, firing
  // solely on settled transitions (150ms debounce above), never per
  // frame. The scroll hold pauses/resumes imperatively in the subscriber
  // below without touching React state.
  useEffect(() => {
    if (!initialized) return;
    const v = activeRef.current;
    if (!v) return;
    if (!isSectionVisibleSettled) {
      v.pause();
      if (!isMutedRef.current) setVideoAudioActive(false);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      // On low-tier devices, unload off-screen video to free hardware decoder memory
      if (tier === "low" && sourcesLoadedRef.current !== null) {
        v.removeAttribute("src");
        while (v.firstChild) v.removeChild(v.firstChild);
        try {
          v.load();
        } catch {}
        sourcesLoadedRef.current = null;
      }
    } else if (!scrollHoldRef.current) {
      // Resume autoplay when returning — unless the user explicitly
      // stopped or the scroll hold owns the pause.
      tryResumePlayback();
    }
  }, [
    isSectionVisibleSettled,
    initialized,
    autoplayBlocked,
    tier,
    tryResumePlayback,
    setVideoAudioActive,
  ]);

  // Scroll-settle controller — owns SCROLLING_PAUSED with refs and ONE
  // debounce timer only. Motion frames publish solely while scroll offset
  // changes, so the timer is a true settle detector: EVERY frame (fast
  // or slow tail) resets the single timer, and only genuine silence
  // releases the hold. This never flaps (slow continuous scrolling keeps
  // resetting) and never sticks (a fast flick with no slow tail still
  // gets its resume — the timer is armed on the last frame received).
  // currentTime is preserved: pause/resume never seek, the element is
  // never recreated.
  useEffect(() => {
    if (!initialized) return;
    const armResume = () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
      resumeTimerRef.current = window.setTimeout(() => {
        resumeTimerRef.current = null;
        if (!scrollHoldRef.current) return;
        scrollHoldRef.current = false;
        tryResumePlayback();
      }, SCROLL_SETTLE_RESUME_MS);
    };
    const unsubscribe = subscribeScrollMotion((motion) => {
      const v = activeRef.current;
      if (!v) return;
      if (
        Math.abs(motion.velocity) > SCROLL_PAUSE_VELOCITY &&
        !v.paused &&
        !userPausedRef.current &&
        !scrollHoldRef.current
      ) {
        // First fast frame of a gesture: hold currentTime immediately
        // (imperative — no render) and silence video-side audio.
        scrollHoldRef.current = true;
        v.pause();
        if (!isMutedRef.current) setVideoAudioActive(false);
      }
      // Any motion — fast or slow tail — pushes the settle point out.
      if (scrollHoldRef.current) armResume();
    });
    return () => {
      unsubscribe();
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
    };
  }, [initialized, tryResumePlayback, setVideoAudioActive]);

  // helper to set sources on a video element
  const setVideoSources = useCallback(
    (videoEl: HTMLVideoElement | null, item: VideoItem) => {
      if (!videoEl) return;
      // clear
      videoEl.pause();
      videoEl.removeAttribute("src");
      while (videoEl.firstChild) videoEl.removeChild(videoEl.firstChild);
      const sources = getVideoSources(item);
      sources.forEach((s) => {
        const srcEl = document.createElement("source");
        srcEl.src = s.src;
        srcEl.type = s.type;
        videoEl.appendChild(srcEl);
      });
      videoEl.load();
    },
    [],
  );

  // Fast cinematic cut on the player frame — transform/opacity only
  // (compositor), cancellable so rapid switching never stacks animations.
  // Single stable <video> element: no remount, no ref races. Deliberately
  // Apple-principle video switch: gentle cross-dissolve + micro-scale
  const playCut = useCallback((_dir: 1 | -1) => {
    void _dir;
    const frame = frameRef.current;
    if (!frame || typeof frame.animate !== "function") return;
    try {
      cutAnimRef.current?.cancel();
      if (reducedMotionRef.current) {
        cutAnimRef.current =
          frame.animate([{ opacity: 0.45 }, { opacity: 1 }], {
            duration: 160,
            easing: "ease-out",
          }) ?? null;
        return;
      }
      cutAnimRef.current =
        frame.animate(
          [
            {
              opacity: 1,
              transform: "scale(1)",
              offset: 0,
            },
            {
              opacity: 0,
              transform: "scale(0.97)",
              offset: 0.36,
            },
            {
              opacity: 0,
              transform: "scale(1.02)",
              offset: 0.5,
            },
            {
              opacity: 1,
              transform: "scale(1)",
              offset: 1,
            },
          ],
          { duration: VIDEO_SWITCH_MS, easing: EASE_APPLE_SHEET },
        ) ?? null;
    } catch {
      // WAAPI unavailable — state still updates, UI stays functional.
    }
  }, []);

  // Single commit path for every index change (tap, keyboard, auto).
  // Generation-guarded: rapid 01 → 03 → 05 always settles on 05
  // with matching metadata — no stale timeouts win. The visual floor
  // is VIDEO_SWITCH_MS; if the swapped source is not yet playable by
  // then, the transitioning state persists until canplay or the bounded
  // VIDEO_READY_TIMEOUT_MS ceiling — never indefinitely.
  const commitIndex = useCallback(
    (target: number) => {
      const cur = currentIndexRef.current;
      if (target === cur || target < 0 || target >= total) return;
      const dir = resolveDirection(cur, target, total);
      generationRef.current += 1;
      const gen = generationRef.current;
      mediaReadyRef.current = false;
      swapTimeRef.current =
        typeof performance !== "undefined" ? performance.now() : Date.now();
      playCut(dir);
      setCurrentIndex(target);
      setIsTransitioning(true);
      if (switchTimeoutRef.current !== null) {
        window.clearTimeout(switchTimeoutRef.current);
      }
      const settle = () => {
        if (generationRef.current !== gen) return;
        const now =
          typeof performance !== "undefined" ? performance.now() : Date.now();
        if (mediaReadyRef.current) {
          setIsTransitioning(false);
          return;
        }
        // Media still pending: re-check until the bounded ceiling, so the
        // poster bridge never flashes black and metadata never outruns
        // the picture. Rapid superseding commits cancel via generation.
        if (now - swapTimeRef.current < VIDEO_READY_TIMEOUT_MS) {
          switchTimeoutRef.current = window.setTimeout(settle, 120);
        } else {
          setIsTransitioning(false);
        }
      };
      switchTimeoutRef.current = window.setTimeout(settle, VIDEO_SWITCH_MS);
    },
    [playCut, total],
  );

  // initialize / switch active video (stable element, sources swapped)
  useEffect(() => {
    if (!initialized) return;
    const v = activeRef.current;
    if (!v) return;
    setAutoplayBlocked(false);
    v.muted = isMutedRef.current;
    v.volume = VIDEO_PLAYBACK_VOLUME;

    // Source swaps only when the item actually changes: visibility flips,
    // mute toggles, and the early-init → entry handoff must not tear down
    // and reload already-prepared media on the entry frame.
    if (sourcesLoadedRef.current !== current.id) {
      preloadStartedRef.current = false;
      if (progressRef.current)
        progressRef.current.style.setProperty("--progress", "0");
      setVideoSources(v, current);
      v.currentTime = 0;
      sourcesLoadedRef.current = current.id;
    }

    // Readiness signals for the bounded transition gate above. Cached or
    // fast sources may already be playable — HAVE_ENOUGH_DATA covers it.
    const markReady = () => {
      mediaReadyRef.current = true;
    };
    if (v.readyState >= 3) {
      markReady();
    } else {
      v.addEventListener("canplay", markReady, { once: true });
      v.addEventListener("playing", markReady, { once: true });
    }

    // autoplay muted when visible (settled signal — see declaration).
    // Reduced motion never autoplays: the poster remains until the user
    // explicitly presses play.
    if (isSectionVisibleSettled && !prefersReducedMotion) {
      const p = v.play();
      if (p) {
        p.then(() => {
          setIsPlaying(true);
          if (!isMutedRef.current) setVideoAudioActive(true);
        }).catch(() => {
          setIsPlaying(false);
          setAutoplayBlocked(true);
        });
      }
    } else {
      // Defer to avoid react-hooks/set-state-in-effect cascading render warning.
      // Syncing isPlaying with visibility is intentional.
      queueMicrotask(() => setIsPlaying(false));
    }

    // cleanup preload
    const nv = nextRef.current;
    if (nv) {
      nv.pause();
      nv.removeAttribute("src");
      while (nv.firstChild) nv.removeChild(nv.firstChild);
      try {
        nv.load();
      } catch {}
    }
  }, [
    current,
    initialized,
    isSectionVisibleSettled,
    prefersReducedMotion,
    setVideoSources,
    setVideoAudioActive,
  ]);

  // progress loop — direct DOM, no React state per frame.
  // P2: writes only on meaningful change (0.001 steps); the bar is a
  // scaleX transform so updates never dirty layout.
  const startProgressLoop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const v = activeRef.current;
    const bar = progressRef.current;
    if (!v || !bar) return;
    let lastWritten = "";
    const tick = () => {
      if (!v.duration || Number.isNaN(v.duration) || v.duration === 0) {
        if (lastWritten !== "0") {
          bar.style.setProperty("--progress", "0");
          lastWritten = "0";
        }
      } else {
        const pct = Math.min(100, (v.currentTime / v.duration) * 100);
        // Unitless 0–1: drives the bar via scaleX (transform) instead of
        // width, so the per-frame progress update never dirties layout.
        const next = (pct / 100).toFixed(3);
        if (next !== lastWritten) {
          bar.style.setProperty("--progress", next);
          lastWritten = next;
        }
        // two-window preload at ~75% — deferred while actively
        // scrolling so fetch + source-swap work never lands on the most
        // demanding scroll frames; the next progress tick retries.
        // Constrained tiers skip speculative preload: the poster bridge
        // + bounded ready-wait cover explicit selection without
        // background decode contention.
        if (
          !preloadStartedRef.current &&
          pct >= PRELOAD_THRESHOLD * 100 &&
          !isScrollActive() &&
          tier !== "low"
        ) {
          preloadStartedRef.current = true;
          const nextItem = items[(currentIndexRef.current + 1) % total];
          if (nextItem && nextRef.current) {
            setVideoSources(nextRef.current, nextItem);
            nextRef.current.preload = "auto";
            // don't play, just prepare
          }
        }
      }
      if (!v.paused && !v.ended) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [setVideoSources, total, tier, items]);

  const stopProgressLoop = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  // video events — stable element, bound once per init cycle
  useEffect(() => {
    const v = activeRef.current;
    if (!v || !initialized) return;
    const onPlay = () => {
      setIsPlaying(true);
      startProgressLoop();
    };
    const onPause = () => {
      setIsPlaying(false);
      stopProgressLoop();
    };
    const onTimeUpdate = () => {
      // rAF handles progress, but keep as fallback for preload trigger if rAF paused.
      // Same guards as the rAF path: never preload mid-scroll, and never
      // speculatively on constrained tiers.
      if (
        !preloadStartedRef.current &&
        tier !== "low" &&
        !isScrollActive() &&
        v.duration &&
        v.currentTime / v.duration >= PRELOAD_THRESHOLD
      ) {
        preloadStartedRef.current = true;
        const nextItem = items[(currentIndexRef.current + 1) % total];
        if (nextItem && nextRef.current)
          setVideoSources(nextRef.current, nextItem);
      }
    };
    const onEnded = () => {
      stopProgressLoop();
      if (progressRef.current)
        progressRef.current.style.setProperty("--progress", "1");
      // cyclic advance — silent (no UI sound on automatic advance)
      userPausedRef.current = false;
      commitIndex((currentIndexRef.current + 1) % total);
    };
    const onError = () => {
      setIsPlaying(false);
    };
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    v.addEventListener("timeupdate", onTimeUpdate);
    v.addEventListener("ended", onEnded);
    v.addEventListener("error", onError);
    return () => {
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("timeupdate", onTimeUpdate);
      v.removeEventListener("ended", onEnded);
      v.removeEventListener("error", onError);
    };
  }, [
    initialized,
    startProgressLoop,
    stopProgressLoop,
    total,
    tier,
    items,
    setVideoSources,
    commitIndex,
  ]);

  // track native fullscreen for the icon + aria state
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // cleanup on unmount — cancel cut, timers, rAF, release video resources
  useEffect(() => {
    return () => {
      cutAnimRef.current?.cancel();
      if (switchTimeoutRef.current !== null) {
        window.clearTimeout(switchTimeoutRef.current);
      }
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      // Refs are intentionally read at cleanup time (unmount) to release video resources.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const a = activeRef.current;
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const n = nextRef.current;
      [a, n].forEach((el) => {
        if (!el) return;
        el.pause();
        el.removeAttribute("src");
        while (el.firstChild) el.removeChild(el.firstChild);
        try {
          el.load();
        } catch {}
      });
    };
  }, []);

  const goTo = useCallback(
    (targetId: string) => {
      const idx = items.findIndex((v) => v.id === targetId);
      if (idx === -1 || idx === currentIndexRef.current) return;
      play("video-control");
      // picking a video is an explicit intent to watch — resume the autoplay chain
      userPausedRef.current = false;
      commitIndex(idx);
    },
    [play, commitIndex, items],
  );

  // Desktop-only hover whisper — one tick per newly entered row,
  // never a stream while resting on or sweeping across items.
  const handleHoverItem = useCallback(
    (id: string) => {
      if (!canHoverTick || lastHoverRef.current === id) return;
      lastHoverRef.current = id;
      play("ui-hover");
    },
    [canHoverTick, play],
  );

  const togglePlay = useCallback(() => {
    const v = activeRef.current;
    if (!v) return;
    play("video-control");
    if (v.paused) {
      userPausedRef.current = false;
      v.muted = isMutedRef.current;
      void v
        .play()
        .then(() => {
          setIsPlaying(true);
          if (!isMutedRef.current) setVideoAudioActive(true);
        })
        .catch(() => {
          setIsPlaying(false);
        });
    } else {
      // explicit user stop — autoplay must stay off until the user resumes
      userPausedRef.current = true;
      v.pause();
      if (!isMutedRef.current) setVideoAudioActive(false);
    }
  }, [play, setVideoAudioActive]);

  const toggleMute = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      const v = activeRef.current;
      if (!v) return;
      play("video-control");
      const next = !isMutedRef.current;
      v.muted = next;
      isMutedRef.current = next;
      setIsMuted(next);
      if (!next) {
        v.volume = VIDEO_PLAYBACK_VOLUME;
        if (v.paused) {
          // unmuting while paused starts playback so the tap does something audible
          userPausedRef.current = false;
          void v
            .play()
            .then(() => {
              setIsPlaying(true);
              setVideoAudioActive(true);
            })
            .catch(() => {
              setIsPlaying(false);
            });
        } else setVideoAudioActive(true);
      } else {
        setVideoAudioActive(false);
      }
    },
    [play, setVideoAudioActive],
  );

  const toggleFullscreen = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      play("video-control");
      const wrap = playerWrapRef.current;
      if (!wrap) return;
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      } else if (wrap.requestFullscreen) {
        void wrap.requestFullscreen().catch(() => {});
      }
    },
    [play],
  );

  // Poster bridges the source-swap gap: visible until the new video
  // is actually playing, so a cut never flashes black.
  const showPoster = !isPlaying || isTransitioning;

  const handleSelectCategory = useCallback(
    (category: VideoCategory) => {
      play("ui-hover");
      setActiveCategory(category);
      const nextList = items.filter((item) =>
        matchesVideoCategory(item, category),
      );
      if (nextList.length > 0 && !nextList.some((v) => v.id === current.id)) {
        const idx = items.findIndex((v) => v.id === nextList[0]!.id);
        if (idx !== -1) {
          userPausedRef.current = false;
          commitIndex(idx);
        }
      }
    },
    [play, current.id, commitIndex, items],
  );

  const handleShowcaseKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (filteredItems.length <= 1) return;
      event.preventDefault();
      const currentFilteredIdx = filteredItems.findIndex(
        (item) => item.id === current.id,
      );
      const baseIdx = currentFilteredIdx === -1 ? 0 : currentFilteredIdx;
      const step = event.key === "ArrowRight" ? 1 : -1;
      const nextIdx =
        (baseIdx + step + filteredItems.length) % filteredItems.length;
      const nextItem = filteredItems[nextIdx];
      if (nextItem) goTo(nextItem.id);
    },
    [filteredItems, current.id, goTo],
  );

  const pillBlur = !isDesktopLayout
    ? undefined
    : tier === "high"
      ? "blur(10px)"
      : tier === "balanced"
        ? "blur(8px)"
        : undefined;

  return (
    <section
      ref={sectionRef}
      id="video"
      tabIndex={-1}
      onKeyDown={handleShowcaseKeyDown}
      className="section-frame section-tone-videos relative flex min-h-[100dvh] flex-col items-center justify-center overflow-x-clip pt-[max(clamp(84px,11vh,120px),env(safe-area-inset-top))] pb-8 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] outline-none md:pb-12 lg:block lg:min-h-[165dvh] lg:p-0"
      aria-labelledby="video-heading"
    >
      <div className="flex w-full flex-col items-center lg:sticky lg:top-0 lg:min-h-[100dvh] lg:justify-center lg:overflow-x-clip lg:pt-[max(clamp(84px,11vh,120px),env(safe-area-inset-top))] lg:pb-12 lg:pl-[max(1rem,env(safe-area-inset-left))] lg:pr-[max(1rem,env(safe-area-inset-right))]">
        <m.div
          style={
            prefersReducedMotion
              ? { opacity: exitOpacity }
              : {
                  x: exitX,
                  opacity: exitOpacity,
                  maskImage: exitMask,
                  WebkitMaskImage: exitMask,
                }
          }
          className="w-full"
        >
          <Parallax3D depth={10} tilt={1.8} className="w-full">
            <Container className="relative z-10 w-full max-w-none">
              {/* ── compact editorial heading ── */}
              <div className="cinematic-layer cinematic-layer--header mb-3 md:mb-5">
                <m.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
                  animate={enteredOnce ? { opacity: 1, y: 0 } : {}}
                  transition={{
                    duration: 0.7,
                    ease: [0.32, 0.72, 0, 1],
                  }}
                >
                  <h2
                    id="video-heading"
                    className="text-center font-condensed text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] font-normal tracking-[-0.01em] text-foreground uppercase"
                  >
                    <AnimatedText segments="VIDEOS" level="word" />
                  </h2>
                </m.div>
              </div>

              {/* ── centered morphing cinema frame + category pills + bottom filmstrip dock ── */}
              <div className="cinematic-layer cinematic-layer--media flex flex-col items-center">
                <m.div
                  initial={
                    prefersReducedMotion
                      ? false
                      : { opacity: 0, scale: 0.94, y: 24 }
                  }
                  animate={enteredOnce ? { opacity: 1, scale: 1, y: 0 } : {}}
                  transition={{
                    duration: 0.85,
                    ease: [0.32, 0.72, 0, 1],
                  }}
                  className="mx-auto flex w-full justify-center"
                >
                  <div
                    ref={playerWrapRef}
                    className={cn(
                      "relative rounded-[24px] p-[4px]",
                      tier === "low" ? "clay-glass--lite" : "clay-glass",
                      "transition-[width] duration-[550ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
                      current.aspect === "portrait"
                        ? "w-[min(84vw,calc(min(54vh,500px)*9/16))]"
                        : "w-[min(92vw,calc(min(48vh,450px)*16/9))]",
                    )}
                  >
                    <div
                      ref={frameRef}
                      className={cn(
                        "relative w-full overflow-hidden rounded-[20px] bg-black shadow-[inset_0_2px_4px_rgba(255,255,255,0.24),inset_0_-4px_10px_rgba(0,0,0,0.42)] transition-[aspect-ratio] duration-[550ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
                        current.aspect === "portrait"
                          ? "aspect-[9/16]"
                          : "aspect-video",
                      )}
                    >
                      {/* poster bridge — keyed so each film resolves its own frame */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        key={`poster-${current.id}`}
                        src={current.poster}
                        alt=""
                        aria-hidden
                        loading="eager"
                        decoding="async"
                        className={cn(
                          "absolute inset-0 h-full w-full object-contain transition-opacity duration-300 ease-out motion-reduce:transition-none",
                          showPoster ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <video
                        ref={activeRef}
                        className="absolute inset-0 h-full w-full bg-transparent object-contain"
                        poster={current.poster}
                        // Effective mute: global preference OR per-video intent.
                        // React applies this on prop change; imperative paths
                        // above enforce it synchronously between renders.
                        muted={isMuted}
                        playsInline
                        disablePictureInPicture
                        // "auto" once initialized: the early-init observer above
                        // arms this off-screen, so first video bytes arrive before
                        // entry instead of on the visible frame (same pattern the
                        // two-window next-video preload already uses).
                        preload={initialized ? "metadata" : "none"}
                        aria-label={`${current.title}. ${current.meta}`}
                      />

                      {/* restrained metadata gradient — legibility only */}
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/75 via-black/25 to-transparent"
                      />

                      {/* bottom controls */}
                      <div className="absolute inset-x-0 bottom-0 z-10">
                        <div className="flex items-end justify-end gap-4 p-4 md:p-5">
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={toggleMute}
                              aria-label={
                                isMuted ? "Unmute video" : "Mute video"
                              }
                              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-[rgba(255,255,255,0.48)] bg-[rgba(17,17,17,0.45)] lg:backdrop-blur-md text-white shadow-[inset_0_2px_3px_rgba(255,255,255,0.3),inset_0_-3px_6px_rgba(0,0,0,0.55),0_6px_16px_rgba(0,0,0,0.28)] transition-[background-color,transform] duration-200 hover:bg-[rgba(17,17,17,0.62)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 md:h-9 md:w-9"
                            >
                              {isMuted ? (
                                <VolumeX className="h-4 w-4 md:h-3.5 md:w-3.5" />
                              ) : (
                                <Volume2 className="h-4 w-4 md:h-3.5 md:w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={toggleFullscreen}
                              aria-label={
                                isFullscreen
                                  ? "Exit fullscreen"
                                  : "Enter fullscreen"
                              }
                              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-[rgba(255,255,255,0.48)] bg-[rgba(17,17,17,0.45)] lg:backdrop-blur-md text-white shadow-[inset_0_2px_3px_rgba(255,255,255,0.3),inset_0_-3px_6px_rgba(0,0,0,0.55),0_6px_16px_rgba(0,0,0,0.28)] transition-[background-color,transform] duration-200 hover:bg-[rgba(17,17,17,0.62)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 md:h-9 md:w-9"
                            >
                              {isFullscreen ? (
                                <Minimize className="h-4 w-4 md:h-3.5 md:w-3.5" />
                              ) : (
                                <Maximize className="h-4 w-4 md:h-3.5 md:w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                        {/* monochrome #F6F6F4 progress bar */}
                        <div
                          ref={progressRef}
                          aria-hidden="true"
                          className="pointer-events-none relative h-[2px] w-full bg-white/20"
                          style={{ ["--progress" as string]: "0" }}
                        >
                          <div
                            className="absolute inset-y-0 left-0 w-full origin-left bg-[#F6F6F4]"
                            style={{
                              transform: "scaleX(var(--progress, 0))",
                              transformOrigin: "left center",
                            }}
                          />
                        </div>
                      </div>

                      {/* cinematic play / pause — restrained circle, never huge.
                    Idle: play is discoverable. Playing: the frame stays
                    clean, pause reveals on hover/focus. */}
                      <button
                        type="button"
                        onClick={togglePlay}
                        aria-label={
                          isPlaying
                            ? `Pause ${current.title}`
                            : `Play ${current.title}`
                        }
                        className={cn(
                          "group absolute inset-0 z-[1] grid place-items-center transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/60",
                          isPlaying ? "bg-transparent" : "bg-black/20",
                        )}
                      >
                        <span className="flex flex-col items-center gap-2">
                          <span
                            className={cn(
                              "inline-flex h-[60px] w-[60px] items-center justify-center rounded-full border-[1.5px] border-[rgba(255,255,255,0.52)] bg-[rgba(17,17,17,0.48)] lg:backdrop-blur-md text-white shadow-[inset_0_2px_4px_rgba(255,255,255,0.34),inset_0_-4px_10px_rgba(0,0,0,0.55),0_12px_28px_rgba(0,0,0,0.35)] transition-[background-color,opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:scale-100 motion-reduce:transition-none md:h-[72px] md:w-[72px]",
                              isPlaying
                                ? "scale-95 opacity-0 group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100"
                                : "scale-100",
                            )}
                          >
                            {isPlaying ? (
                              <Pause className="h-5 w-5 md:h-6 md:w-6" />
                            ) : (
                              <Play className="h-5 w-5 translate-x-px md:h-6 md:w-6" />
                            )}
                          </span>
                          {!isPlaying ? (
                            <span className="font-sans text-[10px] font-semibold tracking-[0.24em] text-white/0 transition-colors duration-300 group-hover:text-white/85 group-focus-visible:text-white/85 motion-reduce:transition-none">
                              PLAY FILM
                            </span>
                          ) : null}
                        </span>
                      </button>
                    </div>
                  </div>
                </m.div>

                {/* ── category filter pills ── */}
                <div
                  role="tablist"
                  aria-label="Filter videos by category"
                  className="mx-auto mt-[10px] flex w-full max-w-[96vw] flex-nowrap items-center justify-center gap-1 md:mt-[14px] md:max-w-[min(92vw,760px)] md:flex-wrap md:gap-[8px]"
                >
                  {VIDEO_CATEGORIES.map((category) => {
                    const isSelected = activeCategory === category;
                    return (
                      <button
                        key={category}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => handleSelectCategory(category)}
                        style={
                          isSelected || !pillBlur
                            ? undefined
                            : {
                                WebkitBackdropFilter: pillBlur,
                                backdropFilter: pillBlur,
                              }
                        }
                        className={cn(
                          "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-2 py-1 font-sans text-[8.5px] font-semibold tracking-[0.01em] uppercase transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12151A] sm:min-h-[36px] sm:px-3 sm:text-[10px] sm:tracking-[0.04em] md:px-[14px] md:py-[6px] md:text-[11px] md:tracking-[0.06em]",
                          isSelected
                            ? "bg-[#12151A] text-[#F8FAFC]"
                            : tier === "low"
                              ? "clay-glass--lite text-[#18202B] hover:bg-white"
                              : "clay-glass text-[#18202B] hover:bg-white/80",
                        )}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>

                {/* ── bottom filmstrip selector dock ── */}
                <FilmstripDock
                  items={filteredItems}
                  allItems={items}
                  activeId={current.id}
                  entered={enteredOnce}
                  reduceMotion={prefersReducedMotion}
                  tier={tier}
                  onSelect={goTo}
                  onHoverItem={handleHoverItem}
                />
              </div>

              {/* hidden next preload */}
              <video
                ref={nextRef}
                aria-hidden
                muted
                playsInline
                preload="none"
                className="hidden"
              />

              {/* compact bottom — mobile navbar already has its own safe area */}
              <div className="h-2" aria-hidden />
            </Container>
          </Parallax3D>
        </m.div>
      </div>
    </section>
  );
}
