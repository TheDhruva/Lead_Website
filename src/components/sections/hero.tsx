"use client";

import { memo, useEffect, useRef, useState } from "react";

import { m, useMotionValue, useTransform } from "framer-motion";

import { AnimatedText } from "@/components/motion/animated-text";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EASING_OUT, SECTION_IDS } from "@/constants";
import { useCinematicSection } from "@/hooks/use-cinematic-section";
import { type EnterExitState, useEnterExit } from "@/hooks/use-enter-exit";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useSmoothScroll } from "@/hooks/use-smooth-scroll";
import { pointerEngine } from "@/lib/motion/pointer-engine";
import { getOffsetInScrollContainer } from "@/lib/scroll/scroll-container";
import { subscribeScrollMotion } from "@/lib/scroll/scroll-motion-engine";
import { useTheatreIntro } from "@/providers/theatre-intro-provider";

const CTA_SHOWN = { opacity: 1, y: 0, scale: 1 };
const CTA_EXIT = { opacity: 0, y: -8, scale: 0.99 };
const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

const HERO_ICONS = Array.from(
  { length: 9 },
  (_, i) => `/images/hero-icons/icon-${i + 1}.webp`,
);

function HeroIconCycle({
  started,
  prefersReducedMotion,
}: {
  started: boolean;
  prefersReducedMotion: boolean;
}) {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!started || prefersReducedMotion) return;
    let step = 0;
    let timeoutId = 0;

    const scheduleNext = () => {
      // Smooth cyclical tempo: slow (900ms) -> fast (220ms) -> slow (900ms)
      const phase = (step / 14) * Math.PI * 2;
      const delay = Math.round(560 + 340 * Math.cos(phase));
      timeoutId = window.setTimeout(() => {
        step = (step + 1) % 14;
        setActiveIndex((prev) => (prev + 1) % HERO_ICONS.length);
        scheduleNext();
      }, delay);
    };

    scheduleNext();
    return () => window.clearTimeout(timeoutId);
  }, [started, prefersReducedMotion]);

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none relative z-20 -mx-[0.14em] inline-flex h-[1.05em] w-[1.05em] shrink-0 -translate-y-[0.04em] items-center justify-center select-none"
    >
      {HERO_ICONS.map((src, idx) => {
        const isActive = idx === activeIndex;
        return (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            key={src}
            src={src}
            alt=""
            width={256}
            height={256}
            decoding="async"
            loading={idx === 0 ? "eager" : "lazy"}
            style={{
              opacity: isActive ? 1 : 0,
              transform: isActive ? "scale(1)" : "scale(0.86)",
            }}
            className="absolute inset-0 h-full w-full object-contain drop-shadow-[0_4px_10px_rgba(18,21,26,0.12)] transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none"
          />
        );
      })}
    </span>
  );
}

const HeroContent = memo(function HeroContent({
  started,
  ctaState,
  prefersReducedMotion,
  scrollTo,
  ctaRef,
}: {
  started: boolean;
  ctaState: EnterExitState;
  prefersReducedMotion: boolean;
  scrollTo: (hrefOrId: string) => void;
  ctaRef: (element: HTMLDivElement | null) => void;
}) {
  return (
    <m.div
      className="relative z-10 mx-auto flex w-[92%] max-w-[1240px] flex-col items-center px-2 text-center sm:px-6 md:px-10"
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={started ? { opacity: 1 } : {}}
      transition={{
        duration: prefersReducedMotion ? 0 : 0.45,
        ease: APPLE_EASE,
      }}
    >
      <m.div
        animate={
          prefersReducedMotion || !started
            ? undefined
            : { y: [0, -6, 0], rotateZ: [0, 0.35, 0, -0.35, 0] }
        }
        transition={{
          duration: 6.5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="flex w-full flex-col items-center"
      >
        <p
          id="hero-heading-visual"
          className="cinematic-layer cinematic-layer--headline font-condensed text-[clamp(1.85rem,7.5vw,6.75rem)] leading-[1.0] font-normal tracking-[-0.025em] text-[#111111]"
        >
          <span className="inline-flex items-center justify-center whitespace-nowrap uppercase">
            <AnimatedText
              mode="mount"
              start={started}
              exit="block"
              delay={0.04}
              segments="LESS"
              className="inline-block"
            />
            <HeroIconCycle
              started={started}
              prefersReducedMotion={prefersReducedMotion}
            />
            <AnimatedText
              mode="mount"
              start={started}
              exit="block"
              delay={0.14}
              segments="NOISE"
              className="inline-block"
            />
          </span>
          <span className="block whitespace-nowrap uppercase">
            <AnimatedText
              mode="mount"
              start={started}
              exit="block"
              delay={0.22}
              segments="MORE MEANING"
              className="inline-block"
            />
          </span>
        </p>

        <p className="cinematic-layer cinematic-layer--copy mx-auto mt-4 max-w-[52ch] text-center font-sans text-[clamp(0.9rem,1.3vw,1.12rem)] leading-[1.55] font-medium tracking-[0.04em] text-[#18202B] uppercase sm:mt-[24px]">
          <AnimatedText
            mode="mount"
            start={started}
            exit="block"
            level="word"
            delay={0.34}
            segments="WE BUILD WEBSITE DESIGNS, EDIT VIDEOS, AND BRAND IDENTITIES THAT LEAVE A MARK"
          />
        </p>

        <div className="cinematic-layer cinematic-layer--cta relative z-30 mt-6 flex flex-col items-center justify-center gap-3.5 sm:mt-[40px] sm:flex-row sm:gap-[22px]">
          <m.div
            ref={ctaRef}
            className="flex w-full flex-col items-center justify-center gap-3.5 sm:w-auto sm:flex-row sm:gap-[22px]"
            initial={
              prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.985 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1, y: 0, scale: 1 }
                : !started
                  ? {}
                  : ctaState === "exit"
                    ? CTA_EXIT
                    : CTA_SHOWN
            }
            transition={
              ctaState === "exit" && !prefersReducedMotion
                ? { duration: 0.35, ease: EASING_OUT }
                : {
                    duration: 0.55,
                    ease: APPLE_EASE,
                    delay: prefersReducedMotion ? 0 : 0.48,
                  }
            }
          >
            <Button
              size="lg"
              sfx
              className="h-auto min-h-[50px] w-full max-w-[270px] rounded-full !border-[1.5px] !border-[rgba(255,255,255,0.32)] !bg-gradient-to-b !from-[#2C2C32]/95 !to-[#0D0D10]/95 lg:backdrop-blur-md px-[28px] py-[14px] text-[12.5px] font-semibold tracking-[0.08em] !text-[#F6F6F4] uppercase shadow-[inset_0_2px_4px_rgba(255,255,255,0.34),inset_0_-4px_8px_rgba(0,0,0,0.68),0_12px_28px_rgba(17,17,17,0.26),0_3px_8px_rgba(17,17,17,0.14)] hover:!from-[#35353C]/95 hover:!to-[#121216]/95 sm:w-auto sm:max-w-none sm:px-[34px] sm:py-[16px] sm:text-[13px]"
              onClick={() => scrollTo("#contact")}
            >
              I&apos;M READY TO GROW
            </Button>
            <Button
              size="lg"
              variant="ghost"
              sfx
              className="h-auto min-h-[50px] w-full max-w-[270px] rounded-full border-[1.5px] border-[rgba(255,255,255,0.75)] bg-[rgba(255,255,255,0.42)] lg:backdrop-blur-md px-[28px] py-[14px] text-[12.5px] font-semibold tracking-[0.08em] text-[#111111] uppercase shadow-[inset_0_2px_4px_rgba(255,255,255,0.9),inset_0_-4px_8px_rgba(17,17,17,0.10),0_12px_28px_rgba(17,17,17,0.10),0_3px_8px_rgba(17,17,17,0.06)] hover:border-white hover:bg-[rgba(255,255,255,0.58)] sm:w-auto sm:max-w-none sm:px-[34px] sm:py-[16px] sm:text-[13px]"
              onClick={() => scrollTo("#projects")}
            >
              VIEW WORK
            </Button>
          </m.div>
        </div>
      </m.div>
    </m.div>
  );
});

export function Hero() {
  const sectionRef = useRef<HTMLElement>(null);
  const parallaxRef = useRef<HTMLDivElement>(null);
  useCinematicSection(sectionRef, "hero");
  const { scrollTo } = useSmoothScroll();
  const prefersReducedMotion = useReducedMotion();
  const { hasEntered } = useTheatreIntro();
  const started = hasEntered;
  const { ref: ctaRef, state: ctaState } = useEnterExit<HTMLDivElement>(0.4);
  const scrollExitProgress = useMotionValue(0);
  const heroDriftY = useTransform(scrollExitProgress, [0, 1], [0, -56]);
  const heroDriftOpacity = useTransform(
    scrollExitProgress,
    [0, 0.85, 1],
    [1, 0.25, 0],
  );

  // Smooth scroll-linked hero content exit (right cloud lives in ForegroundRightCloud at z-20)
  useEffect(() => {
    let cachedWorkTop = 0;
    let cachedSvcTop = 900;

    const measure = () => {
      const workEl = document.getElementById(SECTION_IDS.work);
      const servicesEl = document.getElementById(SECTION_IDS.services);
      cachedWorkTop = workEl ? getOffsetInScrollContainer(workEl) : 0;
      const fallbackH = window.innerHeight || 900;
      cachedSvcTop = servicesEl
        ? Math.max(cachedWorkTop + 100, getOffsetInScrollContainer(servicesEl))
        : cachedWorkTop + fallbackH;
    };

    measure();
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(measure)
        : null;
    const mainEl = document.getElementById("main-content");
    if (ro && mainEl) ro.observe(mainEl);
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);

    const updateScrollMotion = (scrollTop: number) => {
      if (prefersReducedMotion || !started || window.innerWidth < 1024) {
        return;
      }
      const raw =
        (scrollTop - cachedWorkTop) / Math.max(1, cachedSvcTop - cachedWorkTop);
      const c = raw < 0 ? 0 : raw > 1 ? 1 : raw;
      const pWorkToSvc = c * c * (3 - 2 * c);

      scrollExitProgress.set(pWorkToSvc);
    };

    const unsub = subscribeScrollMotion((next) => {
      updateScrollMotion(next.scroll);
    });

    const unsubPointer = prefersReducedMotion
      ? () => {}
      : pointerEngine.subscribe((frame) => {
          const el = parallaxRef.current;
          if (!el) return;
          const tx = frame.nx * 14;
          const ty = frame.ny * 10;
          const rx = -frame.ny * 3.2;
          const ry = frame.nx * 3.8;
          el.style.transform = `perspective(1100px) translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
        });

    return () => {
      unsub();
      unsubPointer();
      ro?.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, [prefersReducedMotion, started, scrollExitProgress]);

  return (
    <section
      ref={sectionRef}
      id="work"
      className="section-frame section-frame--hero section-tone-hero relative flex min-h-[100dvh] items-center justify-center overflow-hidden pt-[max(5.5rem,var(--nav-safe-top))] pb-10 sm:pb-[max(4rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
      aria-labelledby="hero-heading"
    >
      <h1 id="hero-heading" className="sr-only">
        Less Noise More Meaning
      </h1>

      {/* Subtle radial light scrim behind central text block for #111111 contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[5] bg-[radial-gradient(ellipse_62%_48%_at_50%_50%,rgba(246,246,244,0.72)_0%,rgba(246,246,244,0.32)_52%,transparent_100%)]"
      />

      <m.div
        style={
          prefersReducedMotion
            ? undefined
            : { y: heroDriftY, opacity: heroDriftOpacity }
        }
        className="relative z-10 w-full"
      >
        <div ref={parallaxRef} className="w-full">
          <Container className="relative z-10 w-full min-w-0 max-w-none">
            <HeroContent
              started={started}
              ctaState={ctaState}
              prefersReducedMotion={prefersReducedMotion}
              scrollTo={scrollTo}
              ctaRef={ctaRef}
            />
          </Container>
        </div>
      </m.div>
    </section>
  );
}
