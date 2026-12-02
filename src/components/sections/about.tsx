"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { m } from "framer-motion";

import { AnimatedText } from "@/components/motion/animated-text";
import { Parallax3D } from "@/components/motion/parallax-3d";
import { SECTION_IDS } from "@/constants";
import { aboutPortrait } from "@/data";
import { useCinematicSection } from "@/hooks/use-cinematic-section";
import { usePerformanceTier } from "@/hooks/use-performance-tier";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { getOptimizedMediaUrl } from "@/lib/cloudinary";
import { BLUR_PLACEHOLDER_DATA_URL } from "@/lib/media/image-placeholder";
import { fetchPortfolioItems, mapRowsToAboutData } from "@/lib/portfolio-items";
import { getScrollContainer } from "@/lib/scroll/scroll-container";
import { cn } from "@/lib/utils";

const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

/**
 * About section — minimal personal introduction in a burgundy glass card
 * over the pink twilight cloudscape.
 */
export function About() {
  const sectionRef = useRef<HTMLElement>(null);
  const [revealed, setRevealed] = useState(false);
  const [portrait, setPortrait] = useState<{ src: string | null; alt: string }>(
    aboutPortrait,
  );
  const prefersReducedMotion = useReducedMotion();
  const tier = usePerformanceTier();
  const blurRadius =
    tier === "high"
      ? "blur(18px)"
      : tier === "balanced"
        ? "blur(8px)"
        : undefined;

  useEffect(() => {
    let active = true;
    void fetchPortfolioItems("about").then((rows) => {
      if (!active || rows.length === 0) return;
      const mapped = mapRowsToAboutData(rows);
      if (mapped.portrait) setPortrait(mapped.portrait);
    });
    return () => {
      active = false;
    };
  }, []);

  useCinematicSection(sectionRef, "services");

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { root: getScrollContainer(), threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      id={SECTION_IDS.about}
      aria-labelledby="about-heading"
      className="relative flex min-h-[100dvh] w-full items-center justify-center pt-[max(5.5rem,env(safe-area-inset-top))] pb-[max(3rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:py-12"
    >
      <Parallax3D depth={11} tilt={1.8} className="flex w-full justify-center">
        <m.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
          animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.85,
            ease: APPLE_EASE,
          }}
          style={
            blurRadius
              ? { WebkitBackdropFilter: blurRadius, backdropFilter: blurRadius }
              : undefined
          }
          className={cn(
            "w-[min(92vw,980px)] rounded-[24px] border border-[rgba(246,246,244,0.20)] p-6 shadow-[inset_0_2px_4px_rgba(255,255,255,0.16),inset_0_-5px_12px_rgba(0,0,0,0.42),0_26px_64px_rgba(24,6,12,0.42),0_6px_16px_rgba(24,6,12,0.20)] sm:p-8 md:mt-[48px] md:rounded-[28px] md:p-[clamp(28px,4vw,48px)]",
            tier === "low"
              ? "bg-[rgba(52,14,24,0.92)]"
              : "bg-[rgba(52,14,24,0.74)]",
          )}
        >
          <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[260px_minmax(0,1fr)] md:gap-10 lg:gap-12">
            {/* Portrait — left on desktop, stacked above on mobile */}
            <div className="mx-auto w-full max-w-[180px] sm:max-w-[220px] md:mx-0 md:max-w-[260px]">
              <div
                data-portrait-placeholder="true"
                className={cn(
                  "relative aspect-[4/5] w-full overflow-hidden rounded-[18px] border border-[rgba(246,246,244,0.18)] bg-[#220a10] shadow-[0_12px_30px_rgba(0,0,0,0.28)]",
                  !portrait.src && "border-dashed",
                )}
              >
                {portrait.src ? (
                  <Image
                    src={getOptimizedMediaUrl(portrait.src, "image", 800)}
                    alt={portrait.alt}
                    fill
                    sizes="(max-width: 640px) 180px, (max-width: 768px) 220px, 260px"
                    className="object-cover"
                    loading="lazy"
                    placeholder="blur"
                    blurDataURL={BLUR_PLACEHOLDER_DATA_URL}
                  />
                ) : null}
              </div>
            </div>

            {/* Editorial Copy — right on desktop, centered/clean below on mobile */}
            <div className="flex min-w-0 flex-col gap-4 text-center md:gap-5 md:text-left">
              <h2
                id="about-heading"
                className="font-condensed text-[clamp(1.75rem,3.6vw,3rem)] leading-[1.02] font-normal tracking-[-0.01em] text-[#F6F6F4] uppercase"
              >
                <AnimatedText
                  segments="JUST A GUY, FIGURING THINGS OUT."
                  level="word"
                />
              </h2>

              <p className="mx-auto max-w-[52ch] font-mono text-[0.875rem] leading-[1.68] text-[rgba(246,246,244,0.86)] sm:text-[0.95rem] md:mx-0 md:text-[1.02rem]">
                We&apos;re just a curious bunch of ideas, experiments, and late
                nights trying to make something meaningful. We learn by
                building, make mistakes along the way, and keep getting better
                at what we do. This little corner of the internet is where we
                put some of that work.
              </p>
            </div>
          </div>
        </m.div>
      </Parallax3D>
    </section>
  );
}
