"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { AnimatePresence, m } from "framer-motion";

import { Parallax3D } from "@/components/motion/parallax-3d";
import { THEATRE_INTRO_REVEAL_MS } from "@/constants";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils";
import { useAudio } from "@/providers/audio-provider";
import { useTheatreIntro } from "@/providers/theatre-intro-provider";

// Slow, unhurried Apple-style deceleration curves (~1.1s–1.6s choreography)
const APPLE_EASE_OUT = [0.22, 1, 0.36, 1] as const;
const TEXT_EXIT_DURATION = 0.55;
const EARTH_EXIT_DURATION = 1.1;
const DARK_VEIL_DELAY = 0.12;
const DARK_VEIL_DURATION = 0.85; // Deepens into rich dark state by ~0.97s
const CURTAIN_EXIT_DELAY = 0.98; // Smoothly eases into Hero after dark settle
const CURTAIN_EXIT_DURATION = 1.15;
const MIN_LOAD_MS = 1400;
const MAX_LOAD_MS = 5000;

const PRELOAD_ASSETS_DESKTOP = [
  "/series-reel/space.webp",
  "/series-reel/earth.webp",
  "/series-reel/sky.webp",
  "/series-reel/cloud.webp",
  "/series-reel/meadow.webp",
];

const PRELOAD_ASSETS_MOBILE = [
  "/series-reel/space-mobile.webp",
  "/series-reel/earth-mobile.webp",
  "/series-reel/sky-mobile.webp",
  "/series-reel/cloud-mobile.webp",
  "/series-reel/meadow-mobile.webp",
];

function getPreloadAssets() {
  if (typeof window !== "undefined" && window.innerWidth < 768) {
    return PRELOAD_ASSETS_MOBILE;
  }
  return PRELOAD_ASSETS_DESKTOP;
}

type IntroPhase = "reveal" | "loading" | "ready" | "exiting" | "gone";

function preloadImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = src;
  });
}

export function TheatreIntro() {
  const { isReturning, enter, bootstrapped, markDeparting } = useTheatreIntro();
  const { unlockAudio, play } = useAudio();
  const prefersReducedMotion = useReducedMotion();
  const [phase, setPhase] = useState<IntroPhase>("reveal");
  const [progress, setProgress] = useState(0);
  const handoffRef = useRef(false);

  useEffect(() => {
    if (!bootstrapped || prefersReducedMotion || handoffRef.current) return;

    handoffRef.current = true;
    document.documentElement.classList.add("theatre-intro-live");

    requestAnimationFrame(() => {
      document.getElementById("theatre-boot")?.remove();
    });
  }, [bootstrapped, prefersReducedMotion]);

  const unlockFromGesture = useCallback(() => {
    unlockAudio();
  }, [unlockAudio]);

  useEffect(() => {
    if (!bootstrapped || prefersReducedMotion || phase !== "reveal") return;

    const timer = window.setTimeout(() => {
      setPhase("loading");
    }, THEATRE_INTRO_REVEAL_MS);

    return () => window.clearTimeout(timer);
  }, [bootstrapped, prefersReducedMotion, phase]);

  const beginExit = useCallback(
    (fromUserGesture = false) => {
      if (fromUserGesture) {
        unlockFromGesture();
        requestAnimationFrame(() => {
          play("intro-swell");
          play("hero-transition");
        });
      }

      // Signal Hero to assemble right as the dark transition veil begins parting
      window.setTimeout(() => markDeparting(), 1080);
      setPhase((current) =>
        current === "reveal" || current === "loading" || current === "ready"
          ? "exiting"
          : current,
      );
    },
    [play, unlockFromGesture, markDeparting],
  );

  // Dynamic asset preloading + smooth progress interpolation during "loading"
  useEffect(() => {
    if (prefersReducedMotion || phase !== "loading") return;

    let cancelled = false;
    let rafId = 0;
    const startTime = performance.now();
    let loadedCount = 0;
    const preloadAssets = getPreloadAssets();
    const totalTasks = preloadAssets.length + 1; // images + document.fonts.ready
    let allSettled = false;

    const minFloor = MIN_LOAD_MS;

    const markTaskDone = () => {
      loadedCount += 1;
      if (loadedCount >= totalTasks) {
        allSettled = true;
      }
    };

    preloadAssets.forEach((src) => {
      void preloadImage(src).then(markTaskDone);
    });

    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(markTaskDone, markTaskDone);
    } else {
      markTaskDone();
    }

    const safetyTimer = window.setTimeout(() => {
      allSettled = true;
    }, MAX_LOAD_MS);

    const tick = (now: number) => {
      if (cancelled) return;

      const elapsed = now - startTime;
      const timeRatio = Math.min(1, elapsed / minFloor);
      const assetRatio = loadedCount / totalTasks;

      // Target tracks real asset completion, smoothly bounded by time
      const target =
        allSettled && elapsed >= minFloor
          ? 100
          : Math.min(
              94,
              Math.round((assetRatio * 0.6 + timeRatio * 0.4) * 100),
            );

      setProgress((prev) => {
        if (target >= 100) return 100;
        const next = prev + (target - prev) * 0.18;
        return Math.max(prev, Math.min(99, Math.ceil(next)));
      });

      if (allSettled && elapsed >= minFloor) {
        setProgress(100);
        if (isReturning) {
          window.setTimeout(() => {
            if (!cancelled) beginExit(false);
          }, 120);
        } else {
          setPhase((current) => (current === "loading" ? "ready" : current));
        }
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimer);
    };
  }, [prefersReducedMotion, phase, isReturning, beginExit]);

  useEffect(() => {
    if (prefersReducedMotion || phase !== "ready") return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        beginExit(true);
      } else if (event.key === "Escape") {
        event.preventDefault();
        beginExit(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [prefersReducedMotion, phase, beginExit]);

  const exiting = phase === "exiting";
  const showEnterPrompt = phase === "ready";
  const showProgress = phase === "loading" || phase === "ready" || exiting;
  const contentVisible = phase !== "gone";

  if (!bootstrapped || prefersReducedMotion) {
    return null;
  }

  return (
    <AnimatePresence>
      {contentVisible ? (
        <m.div
          id="theatre-intro"
          role="dialog"
          aria-modal="true"
          aria-label="Welcome to THE DHRUVA"
          aria-busy={phase === "loading" || undefined}
          className={cn(
            "theatre-intro fixed inset-0 z-[200] min-h-[100vh] min-h-[100dvh] h-[100dvh] overflow-hidden bg-[#08080a] text-[#F6F6F4]",
            showEnterPrompt && "cursor-pointer",
          )}
          onClick={() => {
            if (showEnterPrompt) beginExit(true);
          }}
          onKeyDown={(event) => {
            if (!showEnterPrompt) return;
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              beginExit(true);
            }
          }}
          tabIndex={showEnterPrompt ? 0 : -1}
          initial={{ opacity: 1 }}
          animate={exiting ? { opacity: 0 } : { opacity: 1 }}
          transition={{
            duration: exiting ? CURTAIN_EXIT_DURATION : 0,
            delay: exiting ? CURTAIN_EXIT_DELAY : 0,
            ease: APPLE_EASE_OUT,
          }}
          onAnimationComplete={() => {
            if (phase !== "exiting") return;
            setPhase("gone");
            document.documentElement.classList.remove(
              "theatre-active",
              "theatre-intro-live",
            );
            enter();
          }}
        >
          {/* Framer Space & Earth horizon background */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/series-reel/space.webp"
            srcSet="/series-reel/space-mobile.webp 960w, /series-reel/space.webp 1920w"
            sizes="100vw"
            alt=""
            width={1920}
            height={1072}
            fetchPriority="high"
            decoding="async"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover select-none"
          />

          {/* THE DHRUVA slides up from behind the Earth's curvature (generous horizontal margins) */}
          <div className="pointer-events-none absolute inset-x-0 top-[39%] z-10 flex -translate-y-1/2 justify-center px-8 text-center sm:top-[40%]">
            <Parallax3D depth={14} tilt={2.4}>
              <m.h2
                className="font-condensed text-[clamp(2.5rem,7.8vw,6.75rem)] leading-[0.9] font-normal tracking-[-0.01em] text-[#F6F6F4] uppercase"
                initial={{ opacity: 0, y: 44 }}
                animate={
                  exiting ? { opacity: 0, y: -12 } : { opacity: 1, y: 0 }
                }
                transition={{
                  duration: exiting ? TEXT_EXIT_DURATION : 0.9,
                  ease: APPLE_EASE_OUT,
                }}
              >
                THE DHRUVA
              </m.h2>
            </Parallax3D>
          </div>

          {/* Earth horizon wrapped in centered container so Framer transform never overrides -translate-x-1/2 */}
          <div className="pointer-events-none absolute top-[44%] left-1/2 z-[15] w-[210%] -translate-x-1/2 sm:top-[33%] sm:w-[132%]">
            <Parallax3D depth={8} tilt={1.0}>
              <m.img
                src="/series-reel/earth.webp"
                srcSet="/series-reel/earth-mobile.webp 960w, /series-reel/earth.webp 1920w"
                sizes="100vw"
                alt=""
                width={1920}
                height={1072}
                fetchPriority="high"
                decoding="async"
                aria-hidden="true"
                className="block h-auto w-full max-w-none origin-top select-none"
                initial={{ opacity: 1, y: 0, scale: 1 }}
                animate={
                  exiting
                    ? { opacity: 0, y: -180, scale: 1.25 }
                    : { opacity: 1, y: 0, scale: 1 }
                }
                transition={{
                  duration: exiting ? EARTH_EXIT_DURATION : 0.5,
                  delay: exiting ? 0.08 : 0,
                  ease: APPLE_EASE_OUT,
                }}
              />
            </Parallax3D>
          </div>

          {/* Rich dark transition veil that settles the eye before fading into Hero */}
          <m.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[18] bg-[#08080a]"
            initial={{ opacity: 0 }}
            animate={{ opacity: exiting ? 1 : 0 }}
            transition={{
              duration: exiting ? DARK_VEIL_DURATION : 0.2,
              delay: exiting ? DARK_VEIL_DELAY : 0,
              ease: APPLE_EASE_OUT,
            }}
          />

          {/* Top chrome: CREATIVE PORTFOLIO & VOLUME 2026 (11px, 0.08em tracking, 28px + safe-area inset) */}
          <m.header
            className="relative z-20 flex items-center justify-between pl-[max(20px,env(safe-area-inset-left))] pr-[max(20px,env(safe-area-inset-right))] pt-[max(20px,env(safe-area-inset-top))] font-sans text-[11px] leading-none font-medium tracking-[0.08em] text-[#F6F6F4]/90 uppercase sm:pl-[max(28px,env(safe-area-inset-left))] sm:pr-[max(28px,env(safe-area-inset-right))] sm:pt-[max(28px,env(safe-area-inset-top))]"
            initial={{ opacity: 0, y: 8 }}
            animate={
              exiting
                ? { opacity: 0, y: -10 }
                : phase === "reveal"
                  ? { opacity: 0, y: 8 }
                  : { opacity: 1, y: 0 }
            }
            transition={{
              duration: exiting ? TEXT_EXIT_DURATION : 0.6,
              delay: exiting ? 0 : 0.18,
              ease: APPLE_EASE_OUT,
            }}
          >
            <span>CREATIVE PORTFOLIO</span>
            <span>VOLUME 2026</span>
          </m.header>

          {/* Tagline in front of Earth — 24px breathing room below headline */}
          <div className="pointer-events-none absolute inset-x-0 top-[51%] z-20 mt-[24px] flex justify-center px-6 text-center sm:top-[50%]">
            <Parallax3D depth={18} tilt={2.8}>
              <m.p
                className="max-w-[34rem] font-sans text-[13px] leading-[1.618] font-semibold tracking-[0.08em] text-[#F6F6F4]/95 uppercase sm:text-[15px]"
                initial={{ opacity: 0, y: 10 }}
                animate={
                  exiting
                    ? { opacity: 0, y: -10 }
                    : phase === "reveal"
                      ? { opacity: 0, y: 10 }
                      : { opacity: 1, y: 0 }
                }
                transition={{
                  duration: exiting ? TEXT_EXIT_DURATION : 0.65,
                  delay: exiting ? 0 : 0.22,
                  ease: APPLE_EASE_OUT,
                }}
              >
                CREATING HIGH PERFORMANCE
                <br />
                ENVIRONMENTS FOR THE
                <br />
                AVANT GARDE
              </m.p>
            </Parallax3D>
          </div>

          {/* Bottom-left date stamp: 01/2005 (11px, 0.08em tracking, 28px + safe-area inset) */}
          <m.span
            className="pointer-events-none absolute bottom-[max(28px,env(safe-area-inset-bottom))] left-[max(28px,env(safe-area-inset-left))] z-20 font-sans text-[11px] leading-none font-medium tracking-[0.08em] text-[#F6F6F4]/90 uppercase"
            initial={{ opacity: 0, y: 8 }}
            animate={
              exiting
                ? { opacity: 0, y: -10 }
                : phase === "reveal"
                  ? { opacity: 0, y: 8 }
                  : { opacity: 1, y: 0 }
            }
            transition={{
              duration: exiting ? TEXT_EXIT_DURATION : 0.6,
              delay: exiting ? 0 : 0.18,
              ease: APPLE_EASE_OUT,
            }}
          >
            01/2005
          </m.span>

          {/* Bottom-center dynamic progress bar + Click to enter prompt */}
          <m.div
            className="absolute inset-x-0 bottom-[max(28px,env(safe-area-inset-bottom))] z-20 flex flex-col items-center gap-2.5 px-6"
            initial={{ opacity: 0, y: 8 }}
            animate={
              exiting
                ? { opacity: 0, y: -10 }
                : showProgress
                  ? { opacity: 1, y: 0 }
                  : { opacity: 0, y: 8 }
            }
            transition={{
              duration: exiting ? TEXT_EXIT_DURATION : 0.5,
              ease: APPLE_EASE_OUT,
            }}
            aria-hidden={!showProgress}
          >
            <div
              className="h-[2px] w-36 overflow-hidden rounded-full bg-white/20 sm:w-44"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Loading portfolio"
            >
              <span
                className="block h-full w-full origin-left bg-[#F6F6F4] transition-transform duration-150 ease-out"
                style={{ transform: `scaleX(${progress / 100})` }}
                aria-hidden="true"
              />
            </div>

            {showEnterPrompt ? (
              <m.p
                className="font-sans text-[11px] leading-none font-medium tracking-[0.08em] text-[#F6F6F4]/90 uppercase"
                initial={{ opacity: 0, y: 6 }}
                animate={
                  !exiting ? { opacity: 1, y: 0 } : { opacity: 0, y: -8 }
                }
                transition={{ duration: 0.45, ease: APPLE_EASE_OUT }}
              >
                Click to enter
              </m.p>
            ) : (
              <p className="font-sans text-[11px] leading-none font-medium tabular-nums tracking-[0.08em] text-[#F6F6F4]/60 uppercase">
                {progress}%
              </p>
            )}
          </m.div>

          {/* Bottom-right Skip button (11px, 0.08em tracking, 28px + safe-area inset) */}
          <m.button
            type="button"
            className="absolute right-[max(20px,env(safe-area-inset-right))] bottom-[max(20px,env(safe-area-inset-bottom))] z-25 inline-flex min-h-[40px] min-w-[44px] cursor-pointer items-center justify-end border-0 bg-transparent p-0 font-sans text-[11px] leading-none font-medium tracking-[0.08em] text-[#F6F6F4]/65 uppercase transition-colors hover:text-[#F6F6F4] focus-visible:text-[#F6F6F4] focus-visible:outline-none sm:right-[max(28px,env(safe-area-inset-right))] sm:bottom-[max(28px,env(safe-area-inset-bottom))]"
            initial={{ opacity: 0, y: 8 }}
            animate={
              exiting
                ? { opacity: 0, y: -10 }
                : phase === "reveal"
                  ? { opacity: 0, y: 8 }
                  : { opacity: 1, y: 0 }
            }
            transition={{
              duration: exiting ? TEXT_EXIT_DURATION : 0.6,
              delay: exiting ? 0 : 0.18,
              ease: APPLE_EASE_OUT,
            }}
            onClick={(event) => {
              event.stopPropagation();
              beginExit(true);
            }}
          >
            Skip
          </m.button>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}
